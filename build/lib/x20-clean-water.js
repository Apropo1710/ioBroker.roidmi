"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CleanWaterEstimator = exports.EMPTY_LOW_WATER_VALUES = exports.EMPTY_FAULT_CODES = exports.ML_PER_STATION_SELF_CLEAN = exports.MIN_LEARNING_AREA = exports.WATER_LEVEL_WEIGHT = exports.DEFAULT_ML_PER_SQUARE_METRE = exports.CLEAN_WATER_TANK_ML = void 0;
exports.isCleanWaterEmptySignal = isCleanWaterEmptySignal;
exports.isMopping = isMopping;
const xiaomi_x20plus_profile_1 = require("./xiaomi-x20plus-profile");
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
exports.CLEAN_WATER_TANK_ML = 4000;
/** Xiaomi: a full 4 l tank mops up to 280 m². Used until the first learned value. */
exports.DEFAULT_ML_PER_SQUARE_METRE = exports.CLEAN_WATER_TANK_ML / 280;
/** Relative consumption per water level (1 low, 2 medium, 3 high); level 2 is the reference. */
exports.WATER_LEVEL_WEIGHT = { 1: 0.75, 2: 1, 3: 1.25 };
/** Cycles with less weighted area are too short to learn from (e.g. tank was not full). */
exports.MIN_LEARNING_AREA = 20;
/**
 * Estimated water per station self-cleaning (tray filled once, then drained). Not measured;
 * a starting value until the user measures it.
 */
exports.ML_PER_STATION_SELF_CLEAN = 300;
/** Do not learn when the self-cleanings would account for more than half of the tank. */
const MIN_MOPPING_SHARE = 0.5;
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
function isMopping(vacuumState, cleaningMode) {
    if (vacuumState === 7 || vacuumState === 12)
        return true;
    return vacuumState === 1 && (cleaningMode === 0 || cleaningMode === 1);
}
class CleanWaterEstimator {
    state;
    lastArea;
    lastWaterLevel = 2;
    lastLowWater;
    lastVacuumState;
    initialized = false;
    constructor(persisted) {
        const num = (value, fallback) => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;
        const learned = num(persisted?.learnedMlPerSquareMetre, 0);
        this.state = {
            consumedMl: Math.min(exports.CLEAN_WATER_TANK_ML, num(persisted?.consumedMl, 0)),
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
    get mlPerSquareMetre() {
        return this.state.learnedMlPerSquareMetre ?? exports.DEFAULT_ML_PER_SQUARE_METRE;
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
        this.state.consumedMl = Math.min(exports.CLEAN_WATER_TANK_ML * 0.98, this.state.consumedMl + exports.ML_PER_STATION_SELF_CLEAN);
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
                this.state.consumedMl = exports.CLEAN_WATER_TANK_ML;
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
        const perSquareMetre = this.mlPerSquareMetre * (exports.WATER_LEVEL_WEIGHT[this.lastWaterLevel] ?? 1);
        return {
            percent: Math.round((remainingMl / exports.CLEAN_WATER_TANK_ML) * 100),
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
    addMoppedArea(area) {
        const weight = exports.WATER_LEVEL_WEIGHT[this.lastWaterLevel] ?? 1;
        this.state.area += area;
        this.state.weightedArea += area * weight;
        // Keep a little headroom: the tank is only "empty" once the station says so.
        this.state.consumedMl = Math.min(exports.CLEAN_WATER_TANK_ML * 0.98, this.state.consumedMl + area * weight * this.mlPerSquareMetre);
    }
    markEmpty() {
        const weightedArea = this.state.weightedArea;
        let learned;
        const moppingMl = exports.CLEAN_WATER_TANK_ML - this.state.selfCleans * exports.ML_PER_STATION_SELF_CLEAN;
        if (this.state.cycleFromRefill && weightedArea >= exports.MIN_LEARNING_AREA && moppingMl >= exports.CLEAN_WATER_TANK_ML * MIN_MOPPING_SHARE) {
            const measured = moppingMl / weightedArea;
            const previous = this.state.learnedMlPerSquareMetre;
            learned = previous === undefined ? measured : (previous + measured) / 2;
            this.state.learnedMlPerSquareMetre = learned;
            this.state.learnCycles++;
        }
        this.state.empty = true;
        this.state.consumedMl = exports.CLEAN_WATER_TANK_ML;
        this.state.cycleFromRefill = false;
        return { type: "empty", learnedMlPerSquareMetre: learned, weightedArea: round(weightedArea, 1) };
    }
    refill(now) {
        this.state.empty = false;
        this.state.consumedMl = 0;
        this.state.area = 0;
        this.state.weightedArea = 0;
        this.state.selfCleans = 0;
        this.state.cycleFromRefill = true;
        this.state.lastRefill = new Date(now).toISOString();
    }
}
exports.CleanWaterEstimator = CleanWaterEstimator;
