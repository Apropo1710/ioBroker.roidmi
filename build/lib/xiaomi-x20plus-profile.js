"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.XIAOMI_X20_PLUS_DOCKED_STATUSES = exports.XIAOMI_X20_PLUS_BUTTON_POLL_WAIT_MS = exports.XIAOMI_X20_PLUS_SELF_CLEAN_RETRY_DELAY_MS = exports.XIAOMI_X20_PLUS_SELF_CLEAN_STATUS_READS = exports.XIAOMI_X20_PLUS_SELF_CLEAN_ATTEMPTS = exports.XIAOMI_X20_PLUS_STATION_SELF_CLEAN = exports.XIAOMI_X20_PLUS_STATUS = exports.XIAOMI_X20_PLUS_TRACE_KEYS = exports.XIAOMI_X20_PLUS_PROPERTIES = exports.XIAOMI_X20_PLUS_LIFETIME_PROPERTIES = exports.XIAOMI_X20_PLUS_STATION_PROPERTIES = exports.XIAOMI_X20_PLUS_OPTIONAL_SETTINGS = exports.XIAOMI_X20_PLUS_CONSUMABLE_POLL_INTERVAL_MS = exports.XIAOMI_X20_PLUS_CONSUMABLE_PROPERTIES = exports.XIAOMI_X20_PLUS_MODEL = void 0;
exports.formatX20PlusTrace = formatX20PlusTrace;
exports.isXiaomiX20PlusLocalOnlyAction = isXiaomiX20PlusLocalOnlyAction;
exports.decideStationSelfCleanRetry = decideStationSelfCleanRetry;
exports.canStartStationSelfClean = canStartStationSelfClean;
exports.getXiaomiX20PlusStatusText = getXiaomiX20PlusStatusText;
/**
 * Xiaomi Robot Vacuum X20+ (xiaomi.vacuum.c102gl) MIoT profile.
 *
 * This profile is deliberately separate from the Roidmi EVE Plus mapping.
 * Values are taken from the C102GL model-specific reference integration and
 * remain provisional until verified against the user's physical X20+.
 *
 * Do not reuse these SIID/PIID/AIID values for other Xiaomi/Dreame models.
 */
exports.XIAOMI_X20_PLUS_MODEL = "xiaomi.vacuum.c102gl";
/**
 * Consumables are polled every 5 minutes to reduce device traffic.
 */
exports.XIAOMI_X20_PLUS_CONSUMABLE_PROPERTIES = {
    mainBrushLeft: { siid: 9, piid: 1 },
    mainBrushLife: { siid: 9, piid: 2 },
    sideBrushLeft: { siid: 10, piid: 1 },
    sideBrushLife: { siid: 10, piid: 2 },
    filterLife: { siid: 11, piid: 1 },
    filterLeft: { siid: 11, piid: 2 },
    mopLife: { siid: 18, piid: 1 },
    mopLeft: { siid: 18, piid: 2 }
};
exports.XIAOMI_X20_PLUS_CONSUMABLE_POLL_INTERVAL_MS = 300000;
/** Optional C102GL settings; specification-based, not verified on user's firmware. */
exports.XIAOMI_X20_PLUS_OPTIONAL_SETTINGS = {
    childLock: { siid: 4, piid: 27 },
    carpetBoost: { siid: 4, piid: 12 },
    resumeAfterCharging: { siid: 4, piid: 11 }
};
/**
 * Station properties read on the slow cycle. 4/41 is the low-water warning of the Dreame
 * reference (0 none, 1–4 no water left, 5 low, 6 tank not installed); not yet confirmed on C102GL.
 */
exports.XIAOMI_X20_PLUS_STATION_PROPERTIES = {
    lowWaterWarning: { siid: 4, piid: 41 }
};
exports.XIAOMI_X20_PLUS_LIFETIME_PROPERTIES = {
    firstClean: { siid: 12, piid: 1 },
    totalCleaningTime: { siid: 12, piid: 2 },
    totalCleaningCount: { siid: 12, piid: 3 },
    totalCleaningArea: { siid: 12, piid: 4 }
};
exports.XIAOMI_X20_PLUS_PROPERTIES = {
    vacuumState: { siid: 2, piid: 1 },
    fault: { siid: 2, piid: 2 },
    suction: { siid: 2, piid: 3 },
    battery: { siid: 3, piid: 1 },
    chargingState: { siid: 3, piid: 2 },
    cleaningTime: { siid: 4, piid: 2 },
    cleaningArea: { siid: 4, piid: 3 },
    // The X20+ packs sweep/mop type into the low two bits of Dreame clean-setting (4/23).
    cleaningMode: { siid: 4, piid: 23, mask: 0x03 },
    waterboxStatus: { siid: 4, piid: 6 },
    taskStatus: { siid: 4, piid: 7 },
    dryLeftTime: { siid: 2, piid: 5 },
    workMode: { siid: 4, piid: 1 },
    // Read for the station self-cleaning investigation (0.1.88): base station status and
    // water fill/drain self-check. Meaning of the values is not known yet.
    stationStatus: { siid: 4, piid: 25 },
    waterSelfCheck: { siid: 4, piid: 54 }
};
/** Values logged on every change while investigating the station self-cleaning. */
exports.XIAOMI_X20_PLUS_TRACE_KEYS = ["vacuumState", "taskStatus", "workMode", "stationStatus", "waterSelfCheck", "lowWaterWarning"];
function formatX20PlusTrace(previous, current) {
    const parts = [];
    let changed = previous === undefined;
    for (const key of exports.XIAOMI_X20_PLUS_TRACE_KEYS) {
        if (!(key in current))
            continue;
        const before = previous?.[key];
        if (before !== undefined && before !== current[key])
            changed = true;
        parts.push(before !== undefined && before !== current[key] ? `${key} ${before}→${current[key]}` : `${key} ${current[key]}`);
    }
    return changed && parts.length ? parts.join(", ") : undefined;
}
/** Firmware status enum from the hardware-validated C102GL reference profile.
 * Status 13 (Charging complete) is also confirmed by the user's live X20+ data.
 */
exports.XIAOMI_X20_PLUS_STATUS = {
    1: "Saugen",
    2: "Bereit",
    3: "Pausiert",
    4: "Fehler",
    5: "Fährt zur Station",
    6: "Lädt",
    7: "Wischen",
    8: "Trocknet",
    9: "Mopps werden gewaschen",
    10: "Fährt zum Waschen",
    11: "Kartierung",
    12: "Saugen und Wischen",
    13: "Ladung abgeschlossen",
    14: "Firmware-Update",
    19: "Wasserprüfung",
    21: "Waschen pausiert",
    22: "Staubbehälter wird entleert",
    23: "Fernsteuerung"
};
/**
 * Station self-cleaning ("Selbstreinigung der Station"): undocumented Dreame action 4/4 with
 * parameter 4/10 = "5,1". Source: Tasshack/dreame-vacuum issue #716, confirmed there by a user
 * with xiaomi.vacuum.c102gl. The robot leaves the station, the station fills the tray with water
 * and drains it after about three minutes.
 */
exports.XIAOMI_X20_PLUS_STATION_SELF_CLEAN = { siid: 4, aiid: 4, in: [{ piid: 10, value: "5,1" }] };
/** Actions the Xiaomi Cloud rejects because they are not in the published spec; sent locally only. */
const XIAOMI_X20_PLUS_LOCAL_ONLY_ACTIONS = ["stationSelfClean"];
function isXiaomiX20PlusLocalOnlyAction(command) {
    return XIAOMI_X20_PLUS_LOCAL_ONLY_ACTIONS.includes(command);
}
/** Station self-cleaning: send attempts in total, status reads before each retry and the pause before each read. */
exports.XIAOMI_X20_PLUS_SELF_CLEAN_ATTEMPTS = 3;
exports.XIAOMI_X20_PLUS_SELF_CLEAN_STATUS_READS = 3;
exports.XIAOMI_X20_PLUS_SELF_CLEAN_RETRY_DELAY_MS = 3_000;
/**
 * After an unanswered self-cleaning command: resend only if the robot is read back as docked.
 * A different status means the command arrived; no status means the outcome is unknown.
 */
function decideStationSelfCleanRetry(status) {
    if (status === undefined)
        return "unknown";
    return canStartStationSelfClean(status) ? "resend" : "started";
}
/** How long a button press waits for a running status poll before it is dropped. */
exports.XIAOMI_X20_PLUS_BUTTON_POLL_WAIT_MS = 15_000;
/** Statuses in which the robot sits in the station (charging, charged, drying). */
exports.XIAOMI_X20_PLUS_DOCKED_STATUSES = [6, 8, 13];
/** The station self-cleaning sends the robot out of the station, so it may only start while docked. */
function canStartStationSelfClean(status) {
    return status !== undefined && exports.XIAOMI_X20_PLUS_DOCKED_STATUSES.includes(status);
}
function getXiaomiX20PlusStatusText(status) {
    return exports.XIAOMI_X20_PLUS_STATUS[status] ?? `Unbekannter Xiaomi-Status (${status})`;
}
