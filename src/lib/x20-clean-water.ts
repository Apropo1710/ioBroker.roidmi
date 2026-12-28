import { XIAOMI_X20_PLUS_SELF_CLEAN_STATUS } from "./xiaomi-x20plus-profile";

/**
 * Estimate of the X20+ clean water tank (station, 4 l). The station has no level sensor,
 * so consumption is derived from the mopped area per water level, and the water use per
 * square metre is learned separately for each level from full-to-empty cycles.
 *
 * - Mopped area: increments of the job area (4/3) while the robot mops (status 7 or 12,
 *   or status 1 in the modes "vacuum and mop" / "mop"), booked on the water level read at
 *   that moment (bits 16–17 of 4/23). Mode "vacuum before mop" counts only its mop pass;
 *   pure vacuuming never counts. Mop washing in the station is part of the learned values.
 * - Empty: the station reports an empty clean water tank (see isCleanWaterEmptySignal).
 *   When that report disappears, or the refill button is pressed, the tank is full again.
 * - Station self-cleaning (status 30): fixed, measured amount of water, not learned.
 * - Learning: every cycle from a known refill to an empty report gives one equation
 *   area(low)·f1 + area(medium)·f2 + area(high)·f3 = 4000 ml - reserve at the report - self-cleanings.
 *   The values f1–f3 are a least-squares fit over the last cycles, pulled weakly towards
 *   the Xiaomi ratios between the levels (WATER_LEVEL_WEIGHT). A level with enough mopped
 *   area in the cycles is determined by the measurements; a level that was hardly used
 *   follows the measured levels in the default ratio.
 */

export const CLEAN_WATER_TANK_ML = 4000;
/** Xiaomi: a full 4 l tank mops up to 280 m² (medium level). Used until the first learned value. */
export const DEFAULT_ML_PER_SQUARE_METRE = CLEAN_WATER_TANK_ML / 280;
/** Assumed relative consumption per water level (1 low, 2 medium, 3 high); only a prior, the fit overrides it. */
export const WATER_LEVEL_WEIGHT: Readonly<Record<number, number>> = { 1: 0.75, 2: 1, 3: 1.25 };
export const WATER_LEVELS: readonly number[] = [1, 2, 3];
/** Cycles with less weighted area are too short to learn from (e.g. tank was not full). */
export const MIN_LEARNING_AREA = 20;
/** Water per station self-cleaning, measured by the user on the X20+ (05.12.2026). */
export const ML_PER_STATION_SELF_CLEAN = 200;
/**
 * Water still in the tank when the station reports it empty (low-water warning 4/41 = 1,
 * "not enough water for this cleaning"); measured by the user on the X20+ (28.12.2026).
 * Learning counts only the water used up to the report.
 */
export const ML_LEFT_AT_EMPTY_REPORT = 400;
/** The estimate stops at the reserve until the station reports empty. */
const MAX_CONSUMED_ML = CLEAN_WATER_TANK_ML - ML_LEFT_AT_EMPTY_REPORT;
/** Do not learn when the self-cleanings would account for more than half of the tank. */
const MIN_MOPPING_SHARE = 0.5;
/** Learned cycles kept for the fit; older ones drop out so the values can follow changes. */
export const MAX_LEARNED_CYCLES = 6;
/**
 * Strength of the pull towards the default ratio, in m² of mopped area: a level with much
 * more area than this in the kept cycles is set by the measurements alone.
 */
const PRIOR_AREA = 25;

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

/** Values per water level, index 0 = low, 1 = medium, 2 = high. */
export type PerLevel = [number, number, number];

export interface CleanWaterSnapshot {
    percent: number;
    liters: number;
    remainingArea: number;
    /** Water use per m² for low, medium and high (learned or derived from the default). */
    mlPerSquareMetre: PerLevel;
    /** Mopped area per level in the learned cycles; 0 means the level is not measured yet. */
    learnedArea: PerLevel;
    learned: boolean;
    learnCycles: number;
    areaSinceRefill: number;
    selfCleansSinceRefill: number;
    empty: boolean;
    lastRefill: string;
}

export type CleanWaterEvent =
    | { type: "empty"; learned: boolean; mlPerSquareMetre: PerLevel; area: PerLevel }
    | { type: "refilled" }
    | { type: "refilledManually" };

export interface LearnedCycle {
    /** Mopped area per level in m². */
    area: PerLevel;
    /** Full tank minus self-cleanings in ml; the reserve at the empty report is subtracted when fitting. */
    ml: number;
}

interface PersistedState {
    consumedMl: number;
    /** Mopped area per level since the last refill. */
    areaByLevel: PerLevel;
    cycles: LearnedCycle[];
    learnCycles: number;
    cycleFromRefill: boolean;
    selfCleans: number;
    empty: boolean;
    lastRefill: string;
}

/** State written by 0.1.80–0.1.94: one factor for the medium level, area only weighted. */
interface LegacyState {
    weightedArea?: unknown;
    area?: unknown;
    learnedMlPerSquareMetre?: unknown;
}

const round = (value: number, digits: number): number => Number(value.toFixed(digits));
const weightOf = (level: number): number => WATER_LEVEL_WEIGHT[level] ?? 1;

export function isMopping(vacuumState: number | undefined, cleaningMode: number | undefined): boolean {
    if (vacuumState === 7 || vacuumState === 12) return true;
    return vacuumState === 1 && (cleaningMode === 0 || cleaningMode === 1);
}

/**
 * Splits a weighted/real area ratio of the old state into shares per level. The old state
 * only kept the sum, so a ratio of 1.25 means "all high", 1.1 a mix of medium and high.
 * Without a usable ratio everything counts as medium, which matches the old calculation.
 */
export function levelSharesFromRatio(ratio: number | undefined): PerLevel {
    if (ratio === undefined || !Number.isFinite(ratio) || ratio < 0.75 - 1e-6 || ratio > 1.25 + 1e-6) return [0, 1, 0];
    if (ratio >= 1) {
        const high = Math.min(1, (ratio - 1) / 0.25);
        return [0, 1 - high, high];
    }
    const low = Math.min(1, (1 - ratio) / 0.25);
    return [low, 1 - low, 0];
}

/** Water used for mopping up to the empty report. */
const usableMl = (cycle: LearnedCycle): number => Math.max(0, cycle.ml - ML_LEFT_AT_EMPTY_REPORT);

/** Solves a 3×3 linear system by Gaussian elimination; undefined if singular. */
function solve3(matrix: number[][], vector: number[]): number[] | undefined {
    const m = matrix.map((row, i) => [...row, vector[i]]);
    for (let col = 0; col < 3; col++) {
        let pivot = col;
        for (let row = col + 1; row < 3; row++) if (Math.abs(m[row][col]) > Math.abs(m[pivot][col])) pivot = row;
        if (Math.abs(m[pivot][col]) < 1e-12) return undefined;
        [m[col], m[pivot]] = [m[pivot], m[col]];
        for (let row = 0; row < 3; row++) {
            if (row === col) continue;
            const factor = m[row][col] / m[col][col];
            for (let k = col; k < 4; k++) m[row][k] -= factor * m[col][k];
        }
    }
    return [0, 1, 2].map(i => m[i][3] / m[i][i]);
}

/**
 * Water use per m² for each level from the learned cycles: least squares over the cycles
 * plus a weak pull towards the default ratio, scaled to the measured overall consumption.
 */
export function fitWaterUse(cycles: readonly LearnedCycle[]): PerLevel {
    let totalMl = 0;
    let totalWeighted = 0;
    for (const cycle of cycles) {
        totalMl += usableMl(cycle);
        totalWeighted += WATER_LEVELS.reduce((sum, level, i) => sum + cycle.area[i] * weightOf(level), 0);
    }
    const scale = totalWeighted > 0 ? totalMl / totalWeighted : DEFAULT_ML_PER_SQUARE_METRE;
    const prior = WATER_LEVELS.map(level => scale * weightOf(level));
    if (cycles.length === 0) return prior as PerLevel;

    const lambda = PRIOR_AREA * PRIOR_AREA;
    const matrix = [0, 1, 2].map(i => [0, 1, 2].map(j => (i === j ? lambda : 0)));
    const vector = prior.map(p => lambda * p);
    for (const cycle of cycles) {
        for (let i = 0; i < 3; i++) {
            vector[i] += cycle.area[i] * usableMl(cycle);
            for (let j = 0; j < 3; j++) matrix[i][j] += cycle.area[i] * cycle.area[j];
        }
    }
    const fitted = solve3(matrix, vector) ?? prior;
    // Guard against implausible values from contradictory cycles.
    return fitted.map((value, i) => Math.min(prior[i] * 3, Math.max(prior[i] / 3, value))) as PerLevel;
}

export class CleanWaterEstimator {
    private state: PersistedState;
    private factors: PerLevel;
    private lastArea?: number;
    private lastWaterLevel = 2;
    private lastLowWater?: number;
    private lastVacuumState?: number;
    private initialized = false;

    public constructor(persisted?: Partial<PersistedState> & LegacyState) {
        const num = (value: unknown, fallback: number): number =>
            typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;
        const perLevel = (value: unknown): PerLevel | undefined =>
            Array.isArray(value) && value.length === 3 && value.every(v => typeof v === "number" && Number.isFinite(v) && v >= 0)
                ? [value[0], value[1], value[2]] : undefined;

        let areaByLevel = perLevel(persisted?.areaByLevel);
        let cycles: LearnedCycle[] = Array.isArray(persisted?.cycles)
            ? persisted.cycles.flatMap(c => {
                const area = perLevel(c?.area);
                return area && typeof c?.ml === "number" && c.ml > 0 ? [{ area, ml: c.ml }] : [];
            }).slice(-MAX_LEARNED_CYCLES)
            : [];

        if (!areaByLevel) {
            // Migration from the single-factor state: the old cycle and the running one are
            // split by the level mix the running cycle shows (weighted / real area).
            const area = num(persisted?.area, 0);
            const weighted = num(persisted?.weightedArea, 0);
            const shares = levelSharesFromRatio(area > 0 ? weighted / area : undefined);
            areaByLevel = shares.map(share => area * share) as PerLevel;
            const learned = num(persisted?.learnedMlPerSquareMetre, 0);
            if (cycles.length === 0 && learned > 0) {
                // The old value is "ml per medium-equivalent m²" of one full tank.
                const shareWeight = WATER_LEVELS.reduce((sum, level, i) => sum + shares[i] * weightOf(level), 0);
                const realArea = CLEAN_WATER_TANK_ML / learned / shareWeight;
                cycles = [{ area: shares.map(share => realArea * share) as PerLevel, ml: CLEAN_WATER_TANK_ML }];
            }
        }

        this.state = {
            // Older states counted an empty tank as 4000 ml used; the reserve is still in it.
            consumedMl: Math.min(MAX_CONSUMED_ML, num(persisted?.consumedMl, 0)),
            areaByLevel,
            cycles,
            learnCycles: Math.max(cycles.length, Math.floor(num(persisted?.learnCycles, 0))),
            cycleFromRefill: persisted?.cycleFromRefill === true,
            selfCleans: Math.floor(num(persisted?.selfCleans, 0)),
            empty: persisted?.empty === true,
            lastRefill: typeof persisted?.lastRefill === "string" ? persisted.lastRefill : ""
        };
        this.factors = fitWaterUse(cycles);
    }

    public static fromJson(json: unknown): CleanWaterEstimator {
        if (typeof json !== "string" || !json) return new CleanWaterEstimator();
        try {
            return new CleanWaterEstimator(JSON.parse(json) as Partial<PersistedState> & LegacyState);
        } catch {
            return new CleanWaterEstimator();
        }
    }

    public toJson(): string {
        return JSON.stringify(this.state);
    }

    /** Water use per m² at the given level (1–3). */
    public mlPerSquareMetre(level: number): number {
        return this.factors[Math.min(3, Math.max(1, level)) - 1];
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
        this.state.consumedMl = Math.min(MAX_CONSUMED_ML, this.state.consumedMl + ML_PER_STATION_SELF_CLEAN);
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
                this.state.consumedMl = MAX_CONSUMED_ML;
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
        const learnedArea = [0, 1, 2].map(i => round(this.state.cycles.reduce((sum, c) => sum + c.area[i], 0), 1)) as PerLevel;
        return {
            percent: Math.round((remainingMl / CLEAN_WATER_TANK_ML) * 100),
            liters: round(remainingMl / 1000, 2),
            remainingArea: Math.round(remainingMl / this.mlPerSquareMetre(this.lastWaterLevel)),
            mlPerSquareMetre: this.factors.map(f => round(f, 1)) as PerLevel,
            learnedArea,
            learned: this.state.cycles.length > 0,
            learnCycles: this.state.learnCycles,
            areaSinceRefill: round(this.state.areaByLevel.reduce((sum, a) => sum + a, 0), 1),
            selfCleansSinceRefill: this.state.selfCleans,
            empty: this.state.empty,
            lastRefill: this.state.lastRefill
        };
    }

    private addMoppedArea(area: number): void {
        this.state.areaByLevel[this.lastWaterLevel - 1] += area;
        // The estimate stops at the reserve: the tank is only "empty" once the station says so.
        this.state.consumedMl = Math.min(MAX_CONSUMED_ML, this.state.consumedMl + area * this.mlPerSquareMetre(this.lastWaterLevel));
    }

    private markEmpty(): CleanWaterEvent {
        const area = [...this.state.areaByLevel] as PerLevel;
        const weightedArea = WATER_LEVELS.reduce((sum, level, i) => sum + area[i] * weightOf(level), 0);
        const moppingMl = CLEAN_WATER_TANK_ML - this.state.selfCleans * ML_PER_STATION_SELF_CLEAN;
        const learn = this.state.cycleFromRefill && weightedArea >= MIN_LEARNING_AREA
            && moppingMl - ML_LEFT_AT_EMPTY_REPORT >= CLEAN_WATER_TANK_ML * MIN_MOPPING_SHARE;
        if (learn) {
            this.state.cycles = [...this.state.cycles, { area, ml: moppingMl }].slice(-MAX_LEARNED_CYCLES);
            this.state.learnCycles++;
            this.factors = fitWaterUse(this.state.cycles);
        }
        this.state.empty = true;
        this.state.consumedMl = MAX_CONSUMED_ML;
        this.state.cycleFromRefill = false;
        return {
            type: "empty",
            learned: learn,
            mlPerSquareMetre: this.factors.map(f => round(f, 1)) as PerLevel,
            area: area.map(a => round(a, 1)) as PerLevel
        };
    }

    private refill(now: number): void {
        this.state.empty = false;
        this.state.consumedMl = 0;
        this.state.areaByLevel = [0, 0, 0];
        this.state.selfCleans = 0;
        this.state.cycleFromRefill = true;
        this.state.lastRefill = new Date(now).toISOString();
    }
}
