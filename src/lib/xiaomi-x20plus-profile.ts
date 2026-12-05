/**
 * Xiaomi Robot Vacuum X20+ (xiaomi.vacuum.c102gl) MIoT profile.
 *
 * This profile is deliberately separate from the Roidmi EVE Plus mapping.
 * Values are taken from the C102GL model-specific reference integration and
 * remain provisional until verified against the user's physical X20+.
 *
 * Do not reuse these SIID/PIID/AIID values for other Xiaomi/Dreame models.
 */
export const XIAOMI_X20_PLUS_MODEL = "xiaomi.vacuum.c102gl";

export interface MiotPropertyRef {
    readonly siid: number;
    readonly piid: number;
    readonly mask?: number;
}

/**
 * Consumables are polled every 5 minutes to reduce device traffic.
 */
export const XIAOMI_X20_PLUS_CONSUMABLE_PROPERTIES = {
    mainBrushLeft: { siid: 9, piid: 1 },
    mainBrushLife: { siid: 9, piid: 2 },
    sideBrushLeft: { siid: 10, piid: 1 },
    sideBrushLife: { siid: 10, piid: 2 },
    filterLife: { siid: 11, piid: 1 },
    filterLeft: { siid: 11, piid: 2 },
    mopLife: { siid: 18, piid: 1 },
    mopLeft: { siid: 18, piid: 2 }
} as const satisfies Record<string, MiotPropertyRef>;

export const XIAOMI_X20_PLUS_CONSUMABLE_POLL_INTERVAL_MS = 300000;
/** Optional C102GL settings; specification-based, not verified on user's firmware. */
export const XIAOMI_X20_PLUS_OPTIONAL_SETTINGS = {
    childLock: { siid: 4, piid: 27 },
    carpetBoost: { siid: 4, piid: 12 },
    resumeAfterCharging: { siid: 4, piid: 11 }
} as const satisfies Record<string, MiotPropertyRef>;

/**
 * Station properties read on the slow cycle. 4/41 is the low-water warning of the Dreame
 * reference (0 none, 1–4 no water left, 5 low, 6 tank not installed); not yet confirmed on C102GL.
 */
export const XIAOMI_X20_PLUS_STATION_PROPERTIES = {
    lowWaterWarning: { siid: 4, piid: 41 }
} as const satisfies Record<string, MiotPropertyRef>;

export const XIAOMI_X20_PLUS_LIFETIME_PROPERTIES = {
    firstClean: { siid: 12, piid: 1 },
    totalCleaningTime: { siid: 12, piid: 2 },
    totalCleaningCount: { siid: 12, piid: 3 },
    totalCleaningArea: { siid: 12, piid: 4 }
} as const satisfies Record<string, MiotPropertyRef>;

export const XIAOMI_X20_PLUS_PROPERTIES = {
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
} as const satisfies Record<string, MiotPropertyRef>;

/** Values logged on every change while investigating the station self-cleaning. */
export const XIAOMI_X20_PLUS_TRACE_KEYS = ["vacuumState", "taskStatus", "workMode", "stationStatus", "waterSelfCheck", "lowWaterWarning"] as const;

export function formatX20PlusTrace(previous: Record<string, number> | undefined, current: Record<string, number>): string | undefined {
    const parts: string[] = [];
    let changed = previous === undefined;
    for (const key of XIAOMI_X20_PLUS_TRACE_KEYS) {
        if (!(key in current)) continue;
        const before = previous?.[key];
        if (before !== undefined && before !== current[key]) changed = true;
        parts.push(before !== undefined && before !== current[key] ? `${key} ${before}→${current[key]}` : `${key} ${current[key]}`);
    }
    return changed && parts.length ? parts.join(", ") : undefined;
}

/** Firmware status enum from the hardware-validated C102GL reference profile.
 * Status 13 (Charging complete) is also confirmed by the user's live X20+ data.
 */
export const XIAOMI_X20_PLUS_STATUS: Readonly<Record<number, string>> = {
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
export const XIAOMI_X20_PLUS_STATION_SELF_CLEAN = { siid: 4, aiid: 4, in: [{ piid: 10, value: "5,1" }] } as const;

/** Actions the Xiaomi Cloud rejects because they are not in the published spec; sent locally only. */
const XIAOMI_X20_PLUS_LOCAL_ONLY_ACTIONS: readonly string[] = ["stationSelfClean"];

export function isXiaomiX20PlusLocalOnlyAction(command: string): boolean {
    return XIAOMI_X20_PLUS_LOCAL_ONLY_ACTIONS.includes(command);
}

/** Station self-cleaning: send attempts in total, status reads before each retry and the pause before each read. */
export const XIAOMI_X20_PLUS_SELF_CLEAN_ATTEMPTS = 3;
export const XIAOMI_X20_PLUS_SELF_CLEAN_STATUS_READS = 3;
export const XIAOMI_X20_PLUS_SELF_CLEAN_RETRY_DELAY_MS = 3_000;

/**
 * After an unanswered self-cleaning command: resend only if the robot is read back as docked.
 * A different status means the command arrived; no status means the outcome is unknown.
 */
export function decideStationSelfCleanRetry(status: number | undefined): "resend" | "started" | "unknown" {
    if (status === undefined) return "unknown";
    return canStartStationSelfClean(status) ? "resend" : "started";
}

/** How long a button press waits for a running status poll before it is dropped. */
export const XIAOMI_X20_PLUS_BUTTON_POLL_WAIT_MS = 15_000;

/** Statuses in which the robot sits in the station (charging, charged, drying). */
export const XIAOMI_X20_PLUS_DOCKED_STATUSES: readonly number[] = [6, 8, 13];

/** The station self-cleaning sends the robot out of the station, so it may only start while docked. */
export function canStartStationSelfClean(status: number | undefined): boolean {
    return status !== undefined && XIAOMI_X20_PLUS_DOCKED_STATUSES.includes(status);
}

export function getXiaomiX20PlusStatusText(status: number): string {
    return XIAOMI_X20_PLUS_STATUS[status] ?? `Unbekannter Xiaomi-Status (${status})`;
}
