const test = require("node:test");
const assert = require("node:assert/strict");
const {
    CleanWaterEstimator, isMopping, isCleanWaterEmptySignal, levelSharesFromRatio, fitWaterUse,
    DEFAULT_ML_PER_SQUARE_METRE, ML_PER_STATION_SELF_CLEAN, MAX_LEARNED_CYCLES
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
    assert.equal(snap.mlPerSquareMetre[1], Number(DEFAULT_ML_PER_SQUARE_METRE.toFixed(1)));
    assert.deepEqual(snap.learnedArea, [0, 0, 0]);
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
    assert.deepEqual(estimator.observe({ ...MOP, vacuumState: 6, fault: 105 }), { type: "empty", learned: false, mlPerSquareMetre: [10.7, 14.3, 17.9], area: [0, 0, 0] });
    assert.equal(estimator.snapshot().percent, 10, "the reserve at the empty report is still in the tank");
    assert.equal(estimator.snapshot().empty, true);
    // Report disappears: refilled.
    assert.deepEqual(estimator.observe({ ...MOP, vacuumState: 6, fault: 0 }), { type: "refilled" });
    assert.equal(estimator.snapshot().percent, 100);
    assert.notEqual(estimator.snapshot().lastRefill, "");
    // 200 m² at medium level, then empty -> (4000 - 400 reserve) / 200 = 18 ml/m².
    mopJob(estimator, 200);
    const event = estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 200, fault: 105 });
    assert.equal(event.type, "empty");
    assert.equal(event.learned, true);
    assert.equal(event.mlPerSquareMetre[1], 18);
    const snap = estimator.snapshot();
    assert.equal(snap.learned, true);
    assert.equal(snap.learnCycles, 1);
    assert.deepEqual(snap.mlPerSquareMetre, [13.5, 18, 22.5], "unmeasured levels follow in the default ratio");
    assert.deepEqual(snap.learnedArea, [0, 200, 0]);
    // Second cycle of 100 m² (36 ml/m²): least squares over both cycles, weighted by area.
    estimator.observe({ ...MOP, vacuumState: 6, fault: 0 });
    mopJob(estimator, 100);
    assert.equal(estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 100, lowWaterWarning: 2 }).mlPerSquareMetre[1], 21.6);
});

test("short cycles are not learned from", () => {
    const estimator = new CleanWaterEstimator({ cycleFromRefill: true });
    estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 0 });
    mopJob(estimator, 10);
    const event = estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 10, fault: 107 });
    assert.equal(event.learned, false);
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

test("the estimate stops at the reserve before the station reports empty", () => {
    const estimator = new CleanWaterEstimator();
    estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 0 });
    mopJob(estimator, 1000);
    assert.equal(estimator.snapshot().percent, 10);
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
    assert.equal(event.mlPerSquareMetre[1], 22.5);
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
    // 170 m² mopped, then empty: (4000 - 400 reserve - 200) / 170 = 20 ml/m².
    assert.equal(ML_PER_STATION_SELF_CLEAN, 200);
    estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 0 });
    mopJob(estimator, 170);
    assert.equal(estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 170, fault: 105 }).mlPerSquareMetre[1], 20);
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

/** Fills the tank, mops the given jobs ([area, level] pairs), then reports empty. */
function cycle(estimator, jobs, selfCleans = 0) {
    estimator.refillManually();
    for (let i = 0; i < selfCleans; i++) { estimator.observeVacuumState(13); estimator.observeVacuumState(30); }
    for (const [area, level] of jobs) mopJob(estimator, area, { waterLevel: level });
    return estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 0, fault: 105 });
}

test("each level is learned on its own: a medium cycle does not change the learned high value", () => {
    const estimator = new CleanWaterEstimator();
    estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 0 });
    // High: 3600 ml / 160 m² = 22.5 ml/m².
    assert.equal(cycle(estimator, [[160, 3]]).mlPerSquareMetre[2], 22.5);
    assert.equal(estimator.snapshot().mlPerSquareMetre[1], 18, "medium assumed at 80 % of high until measured");
    estimator.observe({ ...MOP, vacuumState: 6, fault: 0 });
    // Medium really uses 16 ml/m² (not 18): 3600 / 225.
    const event = cycle(estimator, [[225, 2]]);
    assert.ok(Math.abs(event.mlPerSquareMetre[1] - 16) <= 0.2, `medium ${event.mlPerSquareMetre[1]}`);
    assert.ok(Math.abs(event.mlPerSquareMetre[2] - 22.5) <= 0.3, `high ${event.mlPerSquareMetre[2]}`);
    assert.deepEqual(estimator.snapshot().learnedArea, [0, 225, 160]);
});

test("switching levels within a cycle: true values are found from mixed cycles", () => {
    const truth = [12, 16, 24];
    const estimator = new CleanWaterEstimator();
    estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 0 });
    // Each cycle mixes high and medium in a different proportion, like real use.
    const mixes = [[0, 0.3, 0.7], [0, 0.6, 0.4], [0, 0.2, 0.8], [0, 0.5, 0.5]];
    let event;
    for (const mix of mixes) {
        const perM2 = mix.reduce((sum, share, i) => sum + share * truth[i], 0);
        const area = 3600 / perM2;
        const jobs = mix.flatMap((share, i) => share > 0 ? [[Math.round(area * share / 5) * 5, i + 1]] : []);
        event = cycle(estimator, jobs);
        estimator.observe({ ...MOP, vacuumState: 6, fault: 0 });
    }
    assert.ok(Math.abs(event.mlPerSquareMetre[1] - 16) < 1, `medium ${event.mlPerSquareMetre[1]}`);
    assert.ok(Math.abs(event.mlPerSquareMetre[2] - 24) < 1, `high ${event.mlPerSquareMetre[2]}`);
});

test("consumption is booked with the level active while mopping", () => {
    const estimator = new CleanWaterEstimator({ cycles: [{ area: [0, 200, 0], ml: 4000 }, { area: [0, 0, 100], ml: 4000 }] });
    estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 0 });
    const [, medium, high] = estimator.snapshot().mlPerSquareMetre;
    mopJob(estimator, 50, { waterLevel: 2 });
    mopJob(estimator, 50, { waterLevel: 3 });
    const expectedMl = 50 * medium + 50 * high;
    assert.ok(Math.abs(estimator.snapshot().liters - (4000 - expectedMl) / 1000) < 0.02);
    // remaining area uses the current level (high).
    assert.equal(estimator.snapshot().remainingArea, Math.round((4000 - expectedMl) / high));
});

test("only the last cycles are kept", () => {
    const estimator = new CleanWaterEstimator();
    estimator.observe({ ...MOP, vacuumState: 6, cleaningArea: 0 });
    for (let i = 0; i < MAX_LEARNED_CYCLES + 2; i++) {
        cycle(estimator, [[200, 2]]);
        estimator.observe({ ...MOP, vacuumState: 6, fault: 0 });
    }
    const snap = estimator.snapshot();
    assert.equal(snap.learnCycles, MAX_LEARNED_CYCLES + 2);
    assert.equal(snap.learnedArea[1], 200 * MAX_LEARNED_CYCLES);
});

test("level shares from the old weighted/real ratio", () => {
    assert.deepEqual(levelSharesFromRatio(1.25), [0, 0, 1]);
    assert.deepEqual(levelSharesFromRatio(1), [0, 1, 0]);
    assert.deepEqual(levelSharesFromRatio(0.75), [1, 0, 0]);
    assert.deepEqual(levelSharesFromRatio(1.125).map(v => Number(v.toFixed(2))), [0, 0.5, 0.5]);
    assert.deepEqual(levelSharesFromRatio(undefined), [0, 1, 0]);
    assert.deepEqual(levelSharesFromRatio(2), [0, 1, 0]);
});

test("migration: an old state learned at high keeps the measured high value", () => {
    // Real state from the user's adapter (0.1.94): 17.2 ml/m² learned, running cycle all high.
    const restored = CleanWaterEstimator.fromJson(JSON.stringify({
        consumedMl: 2601.07, weightedArea: 133.75, area: 107, learnedMlPerSquareMetre: 17.2, learnCycles: 1,
        cycleFromRefill: true, selfCleans: 1, empty: false, lastRefill: "2026-12-03T03:20:57.000Z"
    }));
    const snap = restored.snapshot();
    assert.equal(snap.percent, 35);
    assert.equal(snap.learned, true);
    assert.equal(snap.learnCycles, 1);
    assert.equal(snap.areaSinceRefill, 107);
    // 186 m² at high from the old cycle; with the 400 ml reserve: 3600 / 186 = 19.4 ml/m².
    assert.equal(snap.mlPerSquareMetre[2], 19.4);
    assert.equal(snap.mlPerSquareMetre[1], 15.5);
    assert.equal(snap.learnedArea[2], 186);
    assert.deepEqual(JSON.parse(restored.toJson()).areaByLevel, [0, 0, 107]);
    // The new format round-trips.
    assert.deepEqual(CleanWaterEstimator.fromJson(restored.toJson()).snapshot(), snap);
});

test("migration without a learned value or area falls back to medium", () => {
    const restored = new CleanWaterEstimator({ consumedMl: 500, weightedArea: 0, area: 0 });
    assert.equal(restored.snapshot().learned, false);
    assert.deepEqual(JSON.parse(restored.toJson()).areaByLevel, [0, 0, 0]);
});

test("fit without cycles is the Xiaomi default in the level ratio", () => {
    const [low, medium, high] = fitWaterUse([]);
    assert.equal(medium, DEFAULT_ML_PER_SQUARE_METRE);
    assert.equal(low, medium * 0.75);
    assert.equal(high, medium * 1.25);
});

test("an empty state from before the reserve shows the reserve", () => {
    const restored = new CleanWaterEstimator({ consumedMl: 3920, empty: true, areaByLevel: [0, 130, 48], cycles: [] });
    assert.equal(restored.snapshot().percent, 10);
    assert.equal(restored.snapshot().liters, 0.4);
});

test("the user's two cycles (02.12. high, 28.12. mixed) give values below the old ones", () => {
    const estimator = new CleanWaterEstimator({
        consumedMl: 3600, empty: true, areaByLevel: [0, 0, 0], learnCycles: 2,
        cycles: [{ area: [0, 0, 186], ml: 4000 }, { area: [0, 130, 48], ml: 4000 }]
    });
    const [, medium, high] = estimator.snapshot().mlPerSquareMetre;
    assert.ok(medium > 19 && medium < 22, `medium ${medium}`);
    assert.ok(high > 18 && high < 21, `high ${high}`);
});
