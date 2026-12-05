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
export declare const CLEAN_WATER_TANK_ML = 4000;
/** Xiaomi: a full 4 l tank mops up to 280 m². Used until the first learned value. */
export declare const DEFAULT_ML_PER_SQUARE_METRE: number;
/** Relative consumption per water level (1 low, 2 medium, 3 high); level 2 is the reference. */
export declare const WATER_LEVEL_WEIGHT: Readonly<Record<number, number>>;
/** Cycles with less weighted area are too short to learn from (e.g. tank was not full). */
export declare const MIN_LEARNING_AREA = 20;
/**
 * Estimated water per station self-cleaning (tray filled once, then drained). Not measured;
 * a starting value until the user measures it.
 */
export declare const ML_PER_STATION_SELF_CLEAN = 300;
/**
 * Candidate signals for "clean water tank empty", taken from the Dreame reference integration
 * (C102GL is Dreame-based): fault 105 (clean water tank), 107 (clean water tank dry), and the
 * low-water warning 4/41 values 1–4 ("no water left"). Not yet confirmed on the user's X20+.
 */
export declare const EMPTY_FAULT_CODES: readonly number[];
export declare const EMPTY_LOW_WATER_VALUES: readonly number[];
export declare function isCleanWaterEmptySignal(fault: number | undefined, lowWaterWarning: number | undefined): boolean;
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
export type CleanWaterEvent = {
    type: "empty";
    learnedMlPerSquareMetre?: number;
    weightedArea: number;
} | {
    type: "refilled";
} | {
    type: "refilledManually";
};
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
export declare function isMopping(vacuumState: number | undefined, cleaningMode: number | undefined): boolean;
export declare class CleanWaterEstimator {
    private state;
    private lastArea?;
    private lastWaterLevel;
    private lastLowWater?;
    private lastVacuumState?;
    private initialized;
    constructor(persisted?: Partial<PersistedState>);
    static fromJson(json: unknown): CleanWaterEstimator;
    toJson(): string;
    get mlPerSquareMetre(): number;
    /**
     * Feed the vacuum state of one successful poll. Returns true when a station self-cleaning
     * starts (change to status 30); its water is then counted. The first state after an
     * adapter start is only remembered, so a restart during a self-cleaning does not count twice.
     */
    observeVacuumState(vacuumState: number): boolean;
    /** Feed one successful poll. Returns an event when the tank was reported empty or refilled. */
    observe(o: CleanWaterObservation, now?: number): CleanWaterEvent | undefined;
    /**
     * Manual "tank filled up" (button or voice command). A full tank is a known start, so
     * the next empty report can be learned from. An empty report that is still active
     * sets the estimate back to empty on the next poll.
     */
    refillManually(now?: number): CleanWaterEvent;
    snapshot(): CleanWaterSnapshot;
    private addMoppedArea;
    private markEmpty;
    private refill;
}
export {};
