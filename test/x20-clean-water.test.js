const test = require("node:test");
const assert = require("node:assert/strict");
const {
    CleanWaterEstimator, isMopping, isCleanWaterEmptySignal, DEFAULT_ML_PER_SQUARE_METRE, ML_PER_STATION_SELF_CLEAN
} = require("../build/lib/x20-clean-water.js");

const MOP = { vacuumState: 12, cleaningMode: 0, waterLevel: 2, fault: 0, lowWaterWarning: 0 };

/** Runs one mopping job of the given area in 5 m² steps. */
function mopJob(estimator, area, extra = {}) {
    estimator.observe({ ...MOP, ...extra, vacuumState: 6, cleaningArea: 0 });
    for (let done = 5; done <= area; done += 5) estimator.observe({ ...MOP, ...extra, cleaningArea: done });
    estimator.observe({ ...MOP, ...extra, vacuumState: 6, cleaningArea: area });
}

test("only mopping counts: vacuum-only and the vacuum pass of 'vacuum before mop' are ignored", () => {
    assert.equal(isMopping(12, 0), true);
    assert.equal(isMopping(7, 3), true);
    assert.equal(isMopping(1, 0), true);
    assert.equal(isMopping(1, 2), false);
    assert.equal(isMopping(1, 3), false);
    assert.equal(isMopping(6, 0), false);
});

test("empty signal candidates", () => {
    assert.equal(isCleanWaterEmptySignal(105, undefined), true);
    assert.equal(isCleanWaterEmptySignal(0, 2), true);
    assert.equal(isCleanWaterEmptySignal(0, 5), false, "low water is not empty");
    assert.equal(isCleanWaterEmptySignal(0, 0), false);
});

test("mopped area lowers the estimate with the default factor", () => {
    const estimator = new CleanWaterEstimator();
    estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 0 });
    mopJob(estimator, 70);
    const snap = estimator.snapshot();
    assert.equal(snap.areaSinceRefill, 70);
    assert.equal(snap.percent, 75);
    assert.equal(snap.remainingArea, 210);
    assert.equal(snap.learned, false);
    assert.equal(snap.mlPerSquareMetre, Number(DEFAULT_ML_PER_SQUARE_METRE.toFixed(1)));
});

test("vacuum-only jobs do not consume water", () => {
    const estimator = new CleanWaterEstimator();
    estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 0 });
    mopJob(estimator, 50, { vacuumState: 1, cleaningMode: 2 });
    assert.equal(estimator.snapshot().percent, 100);
});

test("higher water level consumes more", () => {
    const low = new CleanWaterEstimator();
    const high = new CleanWaterEstimator();
    low.observe({ ...MOP, vacuumState: 6, cleaningArea: 0 });
    high.observe({ ...MOP, vacuumState: 6, cleaningArea: 0 });
    mopJob(low, 40, { waterLevel: 1 });
    mopJob(high, 40, { waterLevel: 3 });
    assert.ok(low.snapshot().liters > high.snapshot().liters);
});

test("empty after a known refill learns the factor; refill resets to full", () => {
    const estimator = new CleanWaterEstimator();
    estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 0 });
    // First empty without a known refill: no learning.
    assert.deepEqual(estimator.observe({ ...MOP, vacuumState: 6, fault: 105 }), { type: "empty", learnedMlPerSquareMetre: undefined, weightedArea: 0 });
    assert.equal(estimator.snapshot().percent, 0);
    assert.equal(estimator.snapshot().empty, true);
    // Report disappears: refilled.
    assert.deepEqual(estimator.observe({ ...MOP, vacuumState: 6, fault: 0 }), { type: "refilled" });
    assert.equal(estimator.snapshot().percent, 100);
    assert.notEqual(estimator.snapshot().lastRefill, "");
    // 200 m² at medium level, then empty -> 20 ml/m².
    mopJob(estimator, 200);
    const event = estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 200, fault: 105 });
    assert.equal(event.type, "empty");
    assert.equal(event.learnedMlPerSquareMetre, 20);
    const snap = estimator.snapshot();
    assert.equal(snap.learned, true);
    assert.equal(snap.learnCycles, 1);
    assert.equal(snap.mlPerSquareMetre, 20);
    // Second cycle of 100 m² -> measured 40, averaged with 20 -> 30.
    estimator.observe({ ...MOP, vacuumState: 6, fault: 0 });
    mopJob(estimator, 100);
    assert.equal(estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 100, lowWaterWarning: 2 }).learnedMlPerSquareMetre, 30);
});

test("short cycles are not learned from", () => {
    const estimator = new CleanWaterEstimator({ cycleFromRefill: true });
    estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 0 });
    mopJob(estimator, 10);
    const event = estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 10, fault: 107 });
    assert.equal(event.learnedMlPerSquareMetre, undefined);
});

test("state survives a restart; a refill while the adapter was stopped is detected", () => {
    const estimator = new CleanWaterEstimator();
    estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 0 });
    estimator.observe({ ...MOP, vacuumState: 6, fault: 105 });
    const restored = CleanWaterEstimator.fromJson(estimator.toJson());
    assert.equal(restored.snapshot().empty, true);
    assert.deepEqual(restored.observe({ ...MOP, vacuumState: 6, cleaningArea: 0, fault: 0 }), { type: "refilled" });
    assert.equal(CleanWaterEstimator.fromJson("broken").snapshot().percent, 100);
});

test("the estimate never reaches zero before the station reports empty", () => {
    const estimator = new CleanWaterEstimator();
    estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 0 });
    mopJob(estimator, 1000);
    assert.equal(estimator.snapshot().percent, 2);
    assert.equal(estimator.snapshot().empty, false);
});

test("manual refill resets to full and starts a learnable cycle", () => {
    const estimator = new CleanWaterEstimator();
    estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 0 });
    mopJob(estimator, 100);
    assert.ok(estimator.snapshot().percent < 100);
    assert.deepEqual(estimator.refillManually(), { type: "refilledManually" });
    assert.equal(estimator.snapshot().percent, 100);
    assert.equal(estimator.snapshot().areaSinceRefill, 0);
    mopJob(estimator, 160);
    const event = estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 160, fault: 107 });
    assert.equal(event.learnedMlPerSquareMetre, 25);
});

test("a stale low-water warning does not empty a manually refilled tank", () => {
    const estimator = new CleanWaterEstimator();
    estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 0, lowWaterWarning: 2 });
    assert.equal(estimator.snapshot().empty, true);
    estimator.refillManually();
    // fast poll without a new low-water reading
    assert.equal(estimator.observe({ vacuumState: 6, cleaningArea: 0, fault: 0 }), undefined);
    assert.equal(estimator.snapshot().percent, 100);
});

test("a station self-cleaning is counted once, not on adapter start, and its water is left out of learning", () => {
    const estimator = new CleanWaterEstimator({ cycleFromRefill: true });
    // Adapter starts during a self-cleaning: only remembered.
    assert.equal(estimator.observeVacuumState(30), false);
    assert.equal(estimator.observeVacuumState(30), false);
    assert.equal(estimator.observeVacuumState(13), false);
    // Real run as seen on the device: 13 -> 30 -> 5 -> 13.
    assert.equal(estimator.observeVacuumState(30), true);
    assert.equal(estimator.observeVacuumState(30), false);
    assert.equal(estimator.observeVacuumState(5), false);
    assert.equal(estimator.observeVacuumState(13), false);
    const snap = estimator.snapshot();
    assert.equal(snap.selfCleansSinceRefill, 1);
    assert.equal(snap.liters, (4000 - ML_PER_STATION_SELF_CLEAN) / 1000);
    // 190 m² mopped, then empty: (4000 - 200) / 190 = 20 ml/m².
    assert.equal(ML_PER_STATION_SELF_CLEAN, 200);
    estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 0 });
    mopJob(estimator, 190);
    assert.equal(estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 190, fault: 105 }).learnedMlPerSquareMetre, 20);
    // Refill resets the count.
    estimator.observe({ ...MOP, vacuumState: 6, fault: 0 });
    assert.equal(estimator.snapshot().selfCleansSinceRefill, 0);
});

test("the self-cleaning count survives a restart", () => {
    const estimator = new CleanWaterEstimator();
    estimator.observeVacuumState(13);
    estimator.observeVacuumState(30);
    assert.equal(CleanWaterEstimator.fromJson(estimator.toJson()).snapshot().selfCleansSinceRefill, 1);
});
