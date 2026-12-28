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
export declare const CLEAN_WATER_TANK_ML = 4000;
/** Xiaomi: a full 4 l tank mops up to 280 m² (medium level). Used until the first learned value. */
export declare const DEFAULT_ML_PER_SQUARE_METRE: number;
/** Assumed relative consumption per water level (1 low, 2 medium, 3 high); only a prior, the fit overrides it. */
export declare const WATER_LEVEL_WEIGHT: Readonly<Record<number, number>>;
export declare const WATER_LEVELS: readonly number[];
/** Cycles with less weighted area are too short to learn from (e.g. tank was not full). */
export declare const MIN_LEARNING_AREA = 20;
/** Water per station self-cleaning, measured by the user on the X20+ (05.12.2026). */
export declare const ML_PER_STATION_SELF_CLEAN = 200;
/**
 * Water still in the tank when the station reports it empty (low-water warning 4/41 = 1,
 * "not enough water for this cleaning"); measured by the user on the X20+ (28.12.2026).
 * Learning counts only the water used up to the report.
 */
export declare const ML_LEFT_AT_EMPTY_REPORT = 400;
/** Learned cycles kept for the fit; older ones drop out so the values can follow changes. */
export declare const MAX_LEARNED_CYCLES = 6;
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
export type CleanWaterEvent = {
    type: "empty";
    learned: boolean;
    mlPerSquareMetre: PerLevel;
    area: PerLevel;
} | {
    type: "refilled";
} | {
    type: "refilledManually";
};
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
export declare function isMopping(vacuumState: number | undefined, cleaningMode: number | undefined): boolean;
/**
 * Splits a weighted/real area ratio of the old state into shares per level. The old state
 * only kept the sum, so a ratio of 1.25 means "all high", 1.1 a mix of medium and high.
 * Without a usable ratio everything counts as medium, which matches the old calculation.
 */
export declare function levelSharesFromRatio(ratio: number | undefined): PerLevel;
/**
 * Water use per m² for each level from the learned cycles: least squares over the cycles
 * plus a weak pull towards the default ratio, scaled to the measured overall consumption.
 */
export declare function fitWaterUse(cycles: readonly LearnedCycle[]): PerLevel;
export declare class CleanWaterEstimator {
    private state;
    private factors;
    private lastArea?;
    private lastWaterLevel;
    private lastLowWater?;
    private lastVacuumState?;
    private initialized;
    constructor(persisted?: Partial<PersistedState> & LegacyState);
    static fromJson(json: unknown): CleanWaterEstimator;
    toJson(): string;
    /** Water use per m² at the given level (1–3). */
    mlPerSquareMetre(level: number): number;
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
