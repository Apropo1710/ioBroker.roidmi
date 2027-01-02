/**
 * Xiaomi Robot Vacuum X20+ (xiaomi.vacuum.c102gl) MIoT profile.
 *
 * This profile is deliberately separate from the Roidmi EVE Plus mapping.
 * Values are taken from the C102GL model-specific reference integration and
 * remain provisional until verified against the user's physical X20+.
 *
 * Do not reuse these SIID/PIID/AIID values for other Xiaomi/Dreame models.
 */
export declare const XIAOMI_X20_PLUS_MODEL = "xiaomi.vacuum.c102gl";
export interface MiotPropertyRef {
    readonly siid: number;
    readonly piid: number;
    readonly mask?: number;
}
/**
 * Consumables are polled every 5 minutes to reduce device traffic.
 */
export declare const XIAOMI_X20_PLUS_CONSUMABLE_PROPERTIES: {
    readonly mainBrushLeft: {
        readonly siid: 9;
        readonly piid: 1;
    };
    readonly mainBrushLife: {
        readonly siid: 9;
        readonly piid: 2;
    };
    readonly sideBrushLeft: {
        readonly siid: 10;
        readonly piid: 1;
    };
    readonly sideBrushLife: {
        readonly siid: 10;
        readonly piid: 2;
    };
    readonly filterLife: {
        readonly siid: 11;
        readonly piid: 1;
    };
    readonly filterLeft: {
        readonly siid: 11;
        readonly piid: 2;
    };
    readonly mopLife: {
        readonly siid: 18;
        readonly piid: 1;
    };
    readonly mopLeft: {
        readonly siid: 18;
        readonly piid: 2;
    };
};
export declare const XIAOMI_X20_PLUS_CONSUMABLE_POLL_INTERVAL_MS = 300000;
/**
 * Consumable values to read once right after a successful reset, so the new value does not
 * wait for the 5-minute consumable poll. Empty for every other command.
 */
export declare function getX20PlusResetReadback(command: string): Array<[string, MiotPropertyRef]>;
/** Optional C102GL settings; specification-based, not verified on user's firmware. */
export declare const XIAOMI_X20_PLUS_OPTIONAL_SETTINGS: {
    readonly childLock: {
        readonly siid: 4;
        readonly piid: 27;
    };
    readonly carpetBoost: {
        readonly siid: 4;
        readonly piid: 12;
    };
    readonly resumeAfterCharging: {
        readonly siid: 4;
        readonly piid: 11;
    };
};
/**
 * Station properties read on the slow cycle. 4/41 is the low-water warning of the Dreame
 * reference (0 none, 1–4 no water left, 5 low, 6 tank not installed); not yet confirmed on C102GL.
 */
export declare const XIAOMI_X20_PLUS_STATION_PROPERTIES: {
    readonly lowWaterWarning: {
        readonly siid: 4;
        readonly piid: 41;
    };
};
export declare const XIAOMI_X20_PLUS_LIFETIME_PROPERTIES: {
    readonly firstClean: {
        readonly siid: 12;
        readonly piid: 1;
    };
    readonly totalCleaningTime: {
        readonly siid: 12;
        readonly piid: 2;
    };
    readonly totalCleaningCount: {
        readonly siid: 12;
        readonly piid: 3;
    };
    readonly totalCleaningArea: {
        readonly siid: 12;
        readonly piid: 4;
    };
};
export declare const XIAOMI_X20_PLUS_PROPERTIES: {
    readonly vacuumState: {
        readonly siid: 2;
        readonly piid: 1;
    };
    readonly fault: {
        readonly siid: 2;
        readonly piid: 2;
    };
    readonly suction: {
        readonly siid: 2;
        readonly piid: 3;
    };
    readonly battery: {
        readonly siid: 3;
        readonly piid: 1;
    };
    readonly chargingState: {
        readonly siid: 3;
        readonly piid: 2;
    };
    readonly cleaningTime: {
        readonly siid: 4;
        readonly piid: 2;
    };
    readonly cleaningArea: {
        readonly siid: 4;
        readonly piid: 3;
    };
    readonly cleaningMode: {
        readonly siid: 4;
        readonly piid: 23;
        readonly mask: 3;
    };
    readonly waterboxStatus: {
        readonly siid: 4;
        readonly piid: 6;
    };
    readonly taskStatus: {
        readonly siid: 4;
        readonly piid: 7;
    };
    readonly dryLeftTime: {
        readonly siid: 2;
        readonly piid: 5;
    };
    readonly workMode: {
        readonly siid: 4;
        readonly piid: 1;
    };
};
/** Firmware status enum from the hardware-validated C102GL reference profile.
 * Status 13 (Charging complete) is also confirmed by the user's live X20+ data.
 */
export declare const XIAOMI_X20_PLUS_STATUS: Readonly<Record<number, string>>;
/**
 * Fault codes (2/2), meanings from Tasshack/dreame-vacuum (C102GL is Dreame-based). Only code 68
 * has been observed on the user's X20+ (31.12.2026). Codes for hardware the X20+ does not have
 * are left out and stay numeric.
 */
export declare const XIAOMI_X20_PLUS_FAULTS: Readonly<Record<number, string>>;
/** Log line for a new fault code; unknown codes stay numeric so they can be looked up. */
export declare function describeXiaomiX20PlusFault(code: number): string;
/** Status the X20+ reports while the station cleans itself (robot outside, tray filled and drained). */
export declare const XIAOMI_X20_PLUS_SELF_CLEAN_STATUS = 30;
/**
 * Station self-cleaning ("Selbstreinigung der Station"): undocumented Dreame action 4/4 with
 * parameter 4/10 = "5,1". Source: Tasshack/dreame-vacuum issue #716, confirmed there by a user
 * with xiaomi.vacuum.c102gl. The robot leaves the station, the station fills the tray with water
 * and drains it after about three minutes.
 */
export declare const XIAOMI_X20_PLUS_STATION_SELF_CLEAN: {
    readonly siid: 4;
    readonly aiid: 4;
    readonly in: readonly [{
        readonly piid: 10;
        readonly value: "5,1";
    }];
};
export declare function isXiaomiX20PlusLocalOnlyAction(command: string): boolean;
/**
 * Transport of start, pause, dock and maintenance resets. The setting is missing in installations
 * older than 0.1.100, which used the cloud whenever a sign-in was stored; that stays the default.
 */
export declare function getX20PlusButtonTransport(cloudControlEnabled: boolean | undefined, hasSession: boolean): "cloud" | "local";
/** Station self-cleaning: send attempts in total, status reads before each retry and the pause before each read. */
export declare const XIAOMI_X20_PLUS_SELF_CLEAN_ATTEMPTS = 3;
export declare const XIAOMI_X20_PLUS_SELF_CLEAN_STATUS_READS = 3;
export declare const XIAOMI_X20_PLUS_SELF_CLEAN_RETRY_DELAY_MS = 3000;
/**
 * After an unanswered self-cleaning command: resend only if the robot is read back as docked.
 * A different status means the command arrived; no status means the outcome is unknown.
 */
export declare function decideStationSelfCleanRetry(status: number | undefined): "resend" | "started" | "unknown";
/** How long a button press waits for a running status poll before it is dropped. */
export declare const XIAOMI_X20_PLUS_BUTTON_POLL_WAIT_MS = 15000;
/** Statuses in which the robot sits in the station (charging, charged, drying). */
export declare const XIAOMI_X20_PLUS_DOCKED_STATUSES: readonly number[];
/** The station self-cleaning sends the robot out of the station, so it may only start while docked. */
export declare function canStartStationSelfClean(status: number | undefined): boolean;
export declare function getXiaomiX20PlusStatusText(status: number): string;
