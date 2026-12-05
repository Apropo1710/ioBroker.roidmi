import { XIAOMI_X20_PLUS_SELF_CLEAN_STATUS } from "./xiaomi-x20plus-profile";

/**
 * Estimate of the X20+ clean water tank (station, 4 l). The station has no level sensor,
 * so consumption is derived from the mopped area and the water level, and the factor per
 * square metre is learned from full-to-empty cycles.
 *
 * - Mopped area: increments of the job area (4/3) while the robot mops (status 7 or 12,
 *   or status 1 in the modes "vacuum and mop" / "mop"). Mode "vacuum before mop" counts
 *   only its mop pass; pure vacuuming never counts. Mop washing in the station is part of
 *   the learned factor.
 * - Empty: the station reports an empty clean water tank (candidate signals, see
 *   isCleanWaterEmptySignal). When that report disappears, the tank was refilled.
 * - Station self-cleaning (status 30): each one uses a fixed estimate of water. It is not
 *   learned, because one empty report cannot separate it from the mopping factor; the
 *   mopping factor is learned from the water left after the self-cleanings.
 * - Learning: on an empty report after a known refill,
 *   factor = (4000 ml - self-cleanings × estimate) / weighted area.
 */

export const CLEAN_WATER_TANK_ML = 4000;
/** Xiaomi: a full 4 l tank mops up to 280 m². Used until the first learned value. */
export const DEFAULT_ML_PER_SQUARE_METRE = CLEAN_WATER_TANK_ML / 280;
/** Relative consumption per water level (1 low, 2 medium, 3 high); level 2 is the reference. */
export const WATER_LEVEL_WEIGHT: Readonly<Record<number, number>> = { 1: 0.75, 2: 1, 3: 1.25 };
/** Cycles with less weighted area are too short to learn from (e.g. tank was not full). */
export const MIN_LEARNING_AREA = 20;
/**
 * Estimated water per station self-cleaning (tray filled once, then drained). Not measured;
 * a starting value until the user measures it.
 */
export const ML_PER_STATION_SELF_CLEAN = 300;
/** Do not learn when the self-cleanings would account for more than half of the tank. */
const MIN_MOPPING_SHARE = 0.5;

/**
 * Candidate signals for "clean water tank empty", taken from the Dreame reference integration
 * (C102GL is Dreame-based): fault 105 (clean water tank), 107 (clean water tank dry), and the
 * low-water warning 4/41 values 1–4 ("no water left"). Not yet confirmed on the user's X20+.
 */
export const EMPTY_FAULT_CODES: readonly number[] = [105, 107];
export const EMPTY_LOW_WATER_VALUES: readonly number[] = [1, 2, 3, 4];

export function isCleanWaterEmptySignal(fault: number | undefined, lowWaterWarning: number | undefined): boolean {
    return (fault !== undefined && EMPTY_FAULT_CODES.includes(fault))
        || (lowWaterWarning !== undefined && EMPTY_LOW_WATER_VALUES.includes(lowWaterWarning));
}

export interface CleanWaterObservation {
    vacuumState?: number;
    /** Low two bits of 4/23: 0 vacuum and mop, 1 mop, 2 vacuum, 3 vacuum before mop. */
    cleaningMode?: number;
    /** Water level 1–3 (bits 16–17 of 4/23). */
    waterLevel?: number;
    /** Job area in m² (4/3). */
    cleaningArea?: number;
    fault?: number;
    lowWaterWarning?: number;
}

export interface CleanWaterSnapshot {
    percent: number;
    liters: number;
    remainingArea: number;
    mlPerSquareMetre: number;
    learned: boolean;
    learnCycles: number;
    areaSinceRefill: number;
    selfCleansSinceRefill: number;
    empty: boolean;
    lastRefill: string;
}

export type CleanWaterEvent =
    | { type: "empty"; learnedMlPerSquareMetre?: number; weightedArea: number }
    | { type: "refilled" }
    | { type: "refilledManually" };

interface PersistedState {
    consumedMl: number;
    weightedArea: number;
    area: number;
    learnedMlPerSquareMetre?: number;
    learnCycles: number;
    cycleFromRefill: boolean;
    selfCleans: number;
    empty: boolean;
    lastRefill: string;
}

const round = (value: number, digits: number): number => Number(value.toFixed(digits));

export function isMopping(vacuumState: number | undefined, cleaningMode: number | undefined): boolean {
    if (vacuumState === 7 || vacuumState === 12) return true;
    return vacuumState === 1 && (cleaningMode === 0 || cleaningMode === 1);
}

export class CleanWaterEstimator {
    private state: PersistedState;
    private lastArea?: number;
    private lastWaterLevel = 2;
    private lastLowWater?: number;
    private lastVacuumState?: number;
    private initialized = false;

    public constructor(persisted?: Partial<PersistedState>) {
        const num = (value: unknown, fallback: number): number =>
            typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;
        const learned = num(persisted?.learnedMlPerSquareMetre, 0);
        this.state = {
            consumedMl: Math.min(CLEAN_WATER_TANK_ML, num(persisted?.consumedMl, 0)),
            weightedArea: num(persisted?.weightedArea, 0),
            area: num(persisted?.area, 0),
            learnedMlPerSquareMetre: learned > 0 ? learned : undefined,
            learnCycles: Math.floor(num(persisted?.learnCycles, 0)),
            cycleFromRefill: persisted?.cycleFromRefill === true,
            selfCleans: Math.floor(num(persisted?.selfCleans, 0)),
            empty: persisted?.empty === true,
            lastRefill: typeof persisted?.lastRefill === "string" ? persisted.lastRefill : ""
        };
    }

    public static fromJson(json: unknown): CleanWaterEstimator {
        if (typeof json !== "string" || !json) return new CleanWaterEstimator();
        try {
            return new CleanWaterEstimator(JSON.parse(json) as Partial<PersistedState>);
        } catch {
            return new CleanWaterEstimator();
        }
    }

    public toJson(): string {
        return JSON.stringify(this.state);
    }

    public get mlPerSquareMetre(): number {
        return this.state.learnedMlPerSquareMetre ?? DEFAULT_ML_PER_SQUARE_METRE;
    }

    /**
     * Feed the vacuum state of one successful poll. Returns true when a station self-cleaning
     * starts (change to status 30); its water is then counted. The first state after an
     * adapter start is only remembered, so a restart during a self-cleaning does not count twice.
     */
    public observeVacuumState(vacuumState: number): boolean {
        const previous = this.lastVacuumState;
        this.lastVacuumState = vacuumState;
        if (vacuumState !== XIAOMI_X20_PLUS_SELF_CLEAN_STATUS || previous === undefined || previous === XIAOMI_X20_PLUS_SELF_CLEAN_STATUS) return false;
        this.state.selfCleans++;
        this.state.consumedMl = Math.min(CLEAN_WATER_TANK_ML * 0.98, this.state.consumedMl + ML_PER_STATION_SELF_CLEAN);
        return true;
    }

    /** Feed one successful poll. Returns an event when the tank was reported empty or refilled. */
    public observe(o: CleanWaterObservation, now = Date.now()): CleanWaterEvent | undefined {
        if (o.waterLevel !== undefined && WATER_LEVEL_WEIGHT[o.waterLevel] !== undefined) this.lastWaterLevel = o.waterLevel;
        if (o.lowWaterWarning !== undefined) this.lastLowWater = o.lowWaterWarning;

        if (o.cleaningArea !== undefined && o.cleaningArea >= 0) {
            if (this.lastArea !== undefined && isMopping(o.vacuumState, o.cleaningMode)) {
                // A smaller area means a new job started; its area so far counts as mopped.
                const delta = o.cleaningArea >= this.lastArea ? o.cleaningArea - this.lastArea : o.cleaningArea;
                if (delta > 0) this.addMoppedArea(delta);
            }
            this.lastArea = o.cleaningArea;
        }

        const emptyNow = isCleanWaterEmptySignal(o.fault, this.lastLowWater);
        if (!this.initialized) {
            // Adapter start: take the current report as is, without treating it as a change.
            this.initialized = true;
            if (emptyNow && !this.state.empty) {
                this.state.empty = true;
                this.state.consumedMl = CLEAN_WATER_TANK_ML;
                this.state.cycleFromRefill = false;
            } else if (!emptyNow && this.state.empty) {
                this.refill(now);
                return { type: "refilled" };
            }
            return undefined;
        }
        if (emptyNow && !this.state.empty) return this.markEmpty();
        if (!emptyNow && this.state.empty) {
            this.refill(now);
            return { type: "refilled" };
        }
        return undefined;
    }

    /**
     * Manual "tank filled up" (button or voice command). A full tank is a known start, so
     * the next empty report can be learned from. An empty report that is still active
     * sets the estimate back to empty on the next poll.
     */
    public refillManually(now = Date.now()): CleanWaterEvent {
        // The low-water warning is read every 5 minutes; a stale value must not mark the
        // freshly filled tank as empty again before the next reading.
        this.lastLowWater = undefined;
        this.refill(now);
        return { type: "refilledManually" };
    }

    public snapshot(): CleanWaterSnapshot {
        const remainingMl = Math.max(0, CLEAN_WATER_TANK_ML - this.state.consumedMl);
        const perSquareMetre = this.mlPerSquareMetre * (WATER_LEVEL_WEIGHT[this.lastWaterLevel] ?? 1);
        return {
            percent: Math.round((remainingMl / CLEAN_WATER_TANK_ML) * 100),
            liters: round(remainingMl / 1000, 2),
            remainingArea: Math.round(remainingMl / perSquareMetre),
            mlPerSquareMetre: round(this.mlPerSquareMetre, 1),
            learned: this.state.learnedMlPerSquareMetre !== undefined,
            learnCycles: this.state.learnCycles,
            areaSinceRefill: round(this.state.area, 1),
            selfCleansSinceRefill: this.state.selfCleans,
            empty: this.state.empty,
            lastRefill: this.state.lastRefill
        };
    }

    private addMoppedArea(area: number): void {
        const weight = WATER_LEVEL_WEIGHT[this.lastWaterLevel] ?? 1;
        this.state.area += area;
        this.state.weightedArea += area * weight;
        // Keep a little headroom: the tank is only "empty" once the station says so.
        this.state.consumedMl = Math.min(CLEAN_WATER_TANK_ML * 0.98, this.state.consumedMl + area * weight * this.mlPerSquareMetre);
    }

    private markEmpty(): CleanWaterEvent {
        const weightedArea = this.state.weightedArea;
        let learned: number | undefined;
        const moppingMl = CLEAN_WATER_TANK_ML - this.state.selfCleans * ML_PER_STATION_SELF_CLEAN;
        if (this.state.cycleFromRefill && weightedArea >= MIN_LEARNING_AREA && moppingMl >= CLEAN_WATER_TANK_ML * MIN_MOPPING_SHARE) {
            const measured = moppingMl / weightedArea;
            const previous = this.state.learnedMlPerSquareMetre;
            learned = previous === undefined ? measured : (previous + measured) / 2;
            this.state.learnedMlPerSquareMetre = learned;
            this.state.learnCycles++;
        }
        this.state.empty = true;
        this.state.consumedMl = CLEAN_WATER_TANK_ML;
        this.state.cycleFromRefill = false;
        return { type: "empty", learnedMlPerSquareMetre: learned, weightedArea: round(weightedArea, 1) };
    }

    private refill(now: number): void {
        this.state.empty = false;
        this.state.consumedMl = 0;
        this.state.area = 0;
        this.state.weightedArea = 0;
        this.state.selfCleans = 0;
        this.state.cycleFromRefill = true;
        this.state.lastRefill = new Date(now).toISOString();
    }
}
