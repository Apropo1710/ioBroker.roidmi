"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CleanWaterEstimator = exports.EMPTY_LOW_WATER_VALUES = exports.EMPTY_FAULT_CODES = exports.MAX_LEARNED_CYCLES = exports.ML_LEFT_AT_EMPTY_REPORT = exports.ML_PER_STATION_SELF_CLEAN = exports.MIN_LEARNING_AREA = exports.WATER_LEVELS = exports.WATER_LEVEL_WEIGHT = exports.DEFAULT_ML_PER_SQUARE_METRE = exports.CLEAN_WATER_TANK_ML = void 0;
exports.isCleanWaterEmptySignal = isCleanWaterEmptySignal;
exports.isMopping = isMopping;
exports.levelSharesFromRatio = levelSharesFromRatio;
exports.fitWaterUse = fitWaterUse;
const xiaomi_x20plus_profile_1 = require("./xiaomi-x20plus-profile");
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
exports.CLEAN_WATER_TANK_ML = 4000;
/** Xiaomi: a full 4 l tank mops up to 280 m² (medium level). Used until the first learned value. */
exports.DEFAULT_ML_PER_SQUARE_METRE = exports.CLEAN_WATER_TANK_ML / 280;
/** Assumed relative consumption per water level (1 low, 2 medium, 3 high); only a prior, the fit overrides it. */
exports.WATER_LEVEL_WEIGHT = { 1: 0.75, 2: 1, 3: 1.25 };
exports.WATER_LEVELS = [1, 2, 3];
/** Cycles with less weighted area are too short to learn from (e.g. tank was not full). */
exports.MIN_LEARNING_AREA = 20;
/** Water per station self-cleaning, measured by the user on the X20+ (05.12.2026). */
exports.ML_PER_STATION_SELF_CLEAN = 200;
/**
 * Water still in the tank when the station reports it empty (low-water warning 4/41 = 1,
 * "not enough water for this cleaning"); measured by the user on the X20+ (28.12.2026).
 * Learning counts only the water used up to the report.
 */
exports.ML_LEFT_AT_EMPTY_REPORT = 400;
/** The estimate stops at the reserve until the station reports empty. */
const MAX_CONSUMED_ML = exports.CLEAN_WATER_TANK_ML - exports.ML_LEFT_AT_EMPTY_REPORT;
/** Do not learn when the self-cleanings would account for more than half of the tank. */
const MIN_MOPPING_SHARE = 0.5;
/** Learned cycles kept for the fit; older ones drop out so the values can follow changes. */
exports.MAX_LEARNED_CYCLES = 6;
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
exports.EMPTY_FAULT_CODES = [105, 107];
exports.EMPTY_LOW_WATER_VALUES = [1, 2, 3, 4];
function isCleanWaterEmptySignal(fault, lowWaterWarning) {
    return (fault !== undefined && exports.EMPTY_FAULT_CODES.includes(fault))
        || (lowWaterWarning !== undefined && exports.EMPTY_LOW_WATER_VALUES.includes(lowWaterWarning));
}
const round = (value, digits) => Number(value.toFixed(digits));
const weightOf = (level) => exports.WATER_LEVEL_WEIGHT[level] ?? 1;
function isMopping(vacuumState, cleaningMode) {
    if (vacuumState === 7 || vacuumState === 12)
        return true;
    return vacuumState === 1 && (cleaningMode === 0 || cleaningMode === 1);
}
/**
 * Splits a weighted/real area ratio of the old state into shares per level. The old state
 * only kept the sum, so a ratio of 1.25 means "all high", 1.1 a mix of medium and high.
 * Without a usable ratio everything counts as medium, which matches the old calculation.
 */
function levelSharesFromRatio(ratio) {
    if (ratio === undefined || !Number.isFinite(ratio) || ratio < 0.75 - 1e-6 || ratio > 1.25 + 1e-6)
        return [0, 1, 0];
    if (ratio >= 1) {
        const high = Math.min(1, (ratio - 1) / 0.25);
        return [0, 1 - high, high];
    }
    const low = Math.min(1, (1 - ratio) / 0.25);
    return [low, 1 - low, 0];
}
/** Water used for mopping up to the empty report. */
const usableMl = (cycle) => Math.max(0, cycle.ml - exports.ML_LEFT_AT_EMPTY_REPORT);
/** Solves a 3×3 linear system by Gaussian elimination; undefined if singular. */
function solve3(matrix, vector) {
    const m = matrix.map((row, i) => [...row, vector[i]]);
    for (let col = 0; col < 3; col++) {
        let pivot = col;
        for (let row = col + 1; row < 3; row++)
            if (Math.abs(m[row][col]) > Math.abs(m[pivot][col]))
                pivot = row;
        if (Math.abs(m[pivot][col]) < 1e-12)
            return undefined;
        [m[col], m[pivot]] = [m[pivot], m[col]];
        for (let row = 0; row < 3; row++) {
            if (row === col)
                continue;
            const factor = m[row][col] / m[col][col];
            for (let k = col; k < 4; k++)
                m[row][k] -= factor * m[col][k];
        }
    }
    return [0, 1, 2].map(i => m[i][3] / m[i][i]);
}
/**
 * Water use per m² for each level from the learned cycles: least squares over the cycles
 * plus a weak pull towards the default ratio, scaled to the measured overall consumption.
 */
function fitWaterUse(cycles) {
    let totalMl = 0;
    let totalWeighted = 0;
    for (const cycle of cycles) {
        totalMl += usableMl(cycle);
        totalWeighted += exports.WATER_LEVELS.reduce((sum, level, i) => sum + cycle.area[i] * weightOf(level), 0);
    }
    const scale = totalWeighted > 0 ? totalMl / totalWeighted : exports.DEFAULT_ML_PER_SQUARE_METRE;
    const prior = exports.WATER_LEVELS.map(level => scale * weightOf(level));
    if (cycles.length === 0)
        return prior;
    const lambda = PRIOR_AREA * PRIOR_AREA;
    const matrix = [0, 1, 2].map(i => [0, 1, 2].map(j => (i === j ? lambda : 0)));
    const vector = prior.map(p => lambda * p);
    for (const cycle of cycles) {
        for (let i = 0; i < 3; i++) {
            vector[i] += cycle.area[i] * usableMl(cycle);
            for (let j = 0; j < 3; j++)
                matrix[i][j] += cycle.area[i] * cycle.area[j];
        }
    }
    const fitted = solve3(matrix, vector) ?? prior;
    // Guard against implausible values from contradictory cycles.
    return fitted.map((value, i) => Math.min(prior[i] * 3, Math.max(prior[i] / 3, value)));
}
class CleanWaterEstimator {
    state;
    factors;
    lastArea;
    lastWaterLevel = 2;
    lastLowWater;
    lastVacuumState;
    initialized = false;
    constructor(persisted) {
        const num = (value, fallback) => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;
        const perLevel = (value) => Array.isArray(value) && value.length === 3 && value.every(v => typeof v === "number" && Number.isFinite(v) && v >= 0)
            ? [value[0], value[1], value[2]] : undefined;
        let areaByLevel = perLevel(persisted?.areaByLevel);
        let cycles = Array.isArray(persisted?.cycles)
            ? persisted.cycles.flatMap(c => {
                const area = perLevel(c?.area);
                return area && typeof c?.ml === "number" && c.ml > 0 ? [{ area, ml: c.ml }] : [];
            }).slice(-exports.MAX_LEARNED_CYCLES)
            : [];
        if (!areaByLevel) {
            // Migration from the single-factor state: the old cycle and the running one are
            // split by the level mix the running cycle shows (weighted / real area).
            const area = num(persisted?.area, 0);
            const weighted = num(persisted?.weightedArea, 0);
            const shares = levelSharesFromRatio(area > 0 ? weighted / area : undefined);
            areaByLevel = shares.map(share => area * share);
            const learned = num(persisted?.learnedMlPerSquareMetre, 0);
            if (cycles.length === 0 && learned > 0) {
                // The old value is "ml per medium-equivalent m²" of one full tank.
                const shareWeight = exports.WATER_LEVELS.reduce((sum, level, i) => sum + shares[i] * weightOf(level), 0);
                const realArea = exports.CLEAN_WATER_TANK_ML / learned / shareWeight;
                cycles = [{ area: shares.map(share => realArea * share), ml: exports.CLEAN_WATER_TANK_ML }];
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
    static fromJson(json) {
        if (typeof json !== "string" || !json)
            return new CleanWaterEstimator();
        try {
            return new CleanWaterEstimator(JSON.parse(json));
        }
        catch {
            return new CleanWaterEstimator();
        }
    }
    toJson() {
        return JSON.stringify(this.state);
    }
    /** Water use per m² at the given level (1–3). */
    mlPerSquareMetre(level) {
        return this.factors[Math.min(3, Math.max(1, level)) - 1];
    }
    /**
     * Feed the vacuum state of one successful poll. Returns true when a station self-cleaning
     * starts (change to status 30); its water is then counted. The first state after an
     * adapter start is only remembered, so a restart during a self-cleaning does not count twice.
     */
    observeVacuumState(vacuumState) {
        const previous = this.lastVacuumState;
        this.lastVacuumState = vacuumState;
        if (vacuumState !== xiaomi_x20plus_profile_1.XIAOMI_X20_PLUS_SELF_CLEAN_STATUS || previous === undefined || previous === xiaomi_x20plus_profile_1.XIAOMI_X20_PLUS_SELF_CLEAN_STATUS)
            return false;
        this.state.selfCleans++;
        this.state.consumedMl = Math.min(MAX_CONSUMED_ML, this.state.consumedMl + exports.ML_PER_STATION_SELF_CLEAN);
        return true;
    }
    /** Feed one successful poll. Returns an event when the tank was reported empty or refilled. */
    observe(o, now = Date.now()) {
        if (o.waterLevel !== undefined && exports.WATER_LEVEL_WEIGHT[o.waterLevel] !== undefined)
            this.lastWaterLevel = o.waterLevel;
        if (o.lowWaterWarning !== undefined)
            this.lastLowWater = o.lowWaterWarning;
        if (o.cleaningArea !== undefined && o.cleaningArea >= 0) {
            if (this.lastArea !== undefined && isMopping(o.vacuumState, o.cleaningMode)) {
                // A smaller area means a new job started; its area so far counts as mopped.
                const delta = o.cleaningArea >= this.lastArea ? o.cleaningArea - this.lastArea : o.cleaningArea;
                if (delta > 0)
                    this.addMoppedArea(delta);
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
            }
            else if (!emptyNow && this.state.empty) {
                this.refill(now);
                return { type: "refilled" };
            }
            return undefined;
        }
        if (emptyNow && !this.state.empty)
            return this.markEmpty();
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
    refillManually(now = Date.now()) {
        // The low-water warning is read every 5 minutes; a stale value must not mark the
        // freshly filled tank as empty again before the next reading.
        this.lastLowWater = undefined;
        this.refill(now);
        return { type: "refilledManually" };
    }
    snapshot() {
        const remainingMl = Math.max(0, exports.CLEAN_WATER_TANK_ML - this.state.consumedMl);
        const learnedArea = [0, 1, 2].map(i => round(this.state.cycles.reduce((sum, c) => sum + c.area[i], 0), 1));
        return {
            percent: Math.round((remainingMl / exports.CLEAN_WATER_TANK_ML) * 100),
            liters: round(remainingMl / 1000, 2),
            remainingArea: Math.round(remainingMl / this.mlPerSquareMetre(this.lastWaterLevel)),
            mlPerSquareMetre: this.factors.map(f => round(f, 1)),
            learnedArea,
            learned: this.state.cycles.length > 0,
            learnCycles: this.state.learnCycles,
            areaSinceRefill: round(this.state.areaByLevel.reduce((sum, a) => sum + a, 0), 1),
            selfCleansSinceRefill: this.state.selfCleans,
            empty: this.state.empty,
            lastRefill: this.state.lastRefill
        };
    }
    addMoppedArea(area) {
        this.state.areaByLevel[this.lastWaterLevel - 1] += area;
        // The estimate stops at the reserve: the tank is only "empty" once the station says so.
        this.state.consumedMl = Math.min(MAX_CONSUMED_ML, this.state.consumedMl + area * this.mlPerSquareMetre(this.lastWaterLevel));
    }
    markEmpty() {
        const area = [...this.state.areaByLevel];
        const weightedArea = exports.WATER_LEVELS.reduce((sum, level, i) => sum + area[i] * weightOf(level), 0);
        const moppingMl = exports.CLEAN_WATER_TANK_ML - this.state.selfCleans * exports.ML_PER_STATION_SELF_CLEAN;
        const learn = this.state.cycleFromRefill && weightedArea >= exports.MIN_LEARNING_AREA
            && moppingMl - exports.ML_LEFT_AT_EMPTY_REPORT >= exports.CLEAN_WATER_TANK_ML * MIN_MOPPING_SHARE;
        if (learn) {
            this.state.cycles = [...this.state.cycles, { area, ml: moppingMl }].slice(-exports.MAX_LEARNED_CYCLES);
            this.state.learnCycles++;
            this.factors = fitWaterUse(this.state.cycles);
        }
        this.state.empty = true;
        this.state.consumedMl = MAX_CONSUMED_ML;
        this.state.cycleFromRefill = false;
        return {
            type: "empty",
            learned: learn,
            mlPerSquareMetre: this.factors.map(f => round(f, 1)),
            area: area.map(a => round(a, 1))
        };
    }
    refill(now) {
        this.state.empty = false;
        this.state.consumedMl = 0;
        this.state.areaByLevel = [0, 0, 0];
        this.state.selfCleans = 0;
        this.state.cycleFromRefill = true;
        this.state.lastRefill = new Date(now).toISOString();
    }
}
exports.CleanWaterEstimator = CleanWaterEstimator;
