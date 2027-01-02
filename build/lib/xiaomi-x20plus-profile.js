"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.XIAOMI_X20_PLUS_DOCKED_STATUSES = exports.XIAOMI_X20_PLUS_BUTTON_POLL_WAIT_MS = exports.XIAOMI_X20_PLUS_SELF_CLEAN_RETRY_DELAY_MS = exports.XIAOMI_X20_PLUS_SELF_CLEAN_STATUS_READS = exports.XIAOMI_X20_PLUS_SELF_CLEAN_ATTEMPTS = exports.XIAOMI_X20_PLUS_STATION_SELF_CLEAN = exports.XIAOMI_X20_PLUS_SELF_CLEAN_STATUS = exports.XIAOMI_X20_PLUS_FAULTS = exports.XIAOMI_X20_PLUS_STATUS = exports.XIAOMI_X20_PLUS_PROPERTIES = exports.XIAOMI_X20_PLUS_LIFETIME_PROPERTIES = exports.XIAOMI_X20_PLUS_STATION_PROPERTIES = exports.XIAOMI_X20_PLUS_OPTIONAL_SETTINGS = exports.XIAOMI_X20_PLUS_CONSUMABLE_POLL_INTERVAL_MS = exports.XIAOMI_X20_PLUS_CONSUMABLE_PROPERTIES = exports.XIAOMI_X20_PLUS_MODEL = void 0;
exports.getX20PlusResetReadback = getX20PlusResetReadback;
exports.describeXiaomiX20PlusFault = describeXiaomiX20PlusFault;
exports.isXiaomiX20PlusLocalOnlyAction = isXiaomiX20PlusLocalOnlyAction;
exports.getX20PlusButtonTransport = getX20PlusButtonTransport;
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
const XIAOMI_X20_PLUS_RESET_SERVICES = { resetMainBrush: 9, resetSideBrush: 10, resetFilter: 11, resetMop: 18 };
/**
 * Consumable values to read once right after a successful reset, so the new value does not
 * wait for the 5-minute consumable poll. Empty for every other command.
 */
function getX20PlusResetReadback(command) {
    const siid = XIAOMI_X20_PLUS_RESET_SERVICES[command];
    if (siid === undefined)
        return [];
    return Object.entries(exports.XIAOMI_X20_PLUS_CONSUMABLE_PROPERTIES).filter(([, ref]) => ref.siid === siid);
}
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
    workMode: { siid: 4, piid: 1 }
};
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
    23: "Fernsteuerung",
    // Confirmed on the user's X20+ (05.12.2026): status 30 for the whole station self-cleaning.
    30: "Selbstreinigung der Station"
};
/**
 * Fault codes (2/2), meanings from Tasshack/dreame-vacuum (C102GL is Dreame-based). Only code 68
 * has been observed on the user's X20+ (31.12.2026). Codes for hardware the X20+ does not have
 * are left out and stay numeric.
 */
exports.XIAOMI_X20_PLUS_FAULTS = {
    1: "Räder hängen in der Luft",
    2: "Absturzsensor gestört – Sensor reinigen",
    3: "Stoßsensor klemmt",
    4: "Roboter steht schräg",
    5: "Stoßsensor klemmt",
    6: "Räder hängen in der Luft",
    7: "Optischer Bewegungssensor gestört",
    8: "Staubbehälter fehlt",
    9: "Wassertank fehlt",
    10: "Wassertank leer",
    11: "Filter feucht oder verstopft",
    12: "Hauptbürste umwickelt",
    13: "Seitenbürste umwickelt",
    14: "Filter feucht oder verstopft",
    15: "Roboter steckt fest oder linkes Rad blockiert",
    16: "Roboter steckt fest oder rechtes Rad blockiert",
    17: "Roboter steckt fest, kann sich nicht drehen",
    18: "Roboter steckt fest, kann nicht vorwärts fahren",
    19: "Station nicht gefunden",
    20: "Akku schwach",
    21: "Ladefehler – Ladekontakte reinigen",
    22: "Akkustand fehlerhaft",
    23: "Interner Fehler",
    24: "Visueller Positionssensor gestört – Sensor reinigen",
    25: "Bewegungssensor gestört",
    26: "Optischer Sensor verschmutzt",
    27: "Infrarotsensor verdeckt",
    28: "Station hat keinen Strom",
    29: "Akkufehler – Akkutemperatur prüfen",
    30: "Lüfterdrehzahl fehlerhaft",
    31: "Linkes Rad blockiert",
    32: "Rechtes Rad blockiert",
    33: "Beschleunigungssensor gestört",
    34: "Gyrosensor gestört",
    35: "Gyrosensor gestört",
    36: "Linker Magnetsensor gestört",
    37: "Rechter Magnetsensor gestört",
    38: "Flusssensor gestört",
    39: "Infrarotsensor gestört",
    40: "Kamera gestört",
    41: "Starkes Magnetfeld erkannt",
    42: "Wasserpumpe gestört",
    43: "Interne Uhr gestört",
    44: "Interner Fehler",
    45: "Interner Fehler",
    46: "Interner Fehler",
    47: "Weg blockiert, fährt zur Station zurück",
    48: "Laser-Abstandssensor gestört",
    49: "Stoßsensor des Lasers klemmt",
    50: "Wasserpumpe gestört",
    51: "Filter feucht oder verstopft",
    54: "Kantensensor gestört – Sensor reinigen",
    55: "Roboter steht auf Teppich",
    56: "3D-Hindernissensor gestört – Sensor reinigen",
    57: "Kantensensor gestört – Sensor reinigen",
    58: "Ultraschallsensor gestört",
    59: "Roboter steht in einer Sperrzone oder an einer virtuellen Wand",
    61: "Weg blockiert – Türen und Hindernisse prüfen",
    62: "Weg blockiert – Türen und Hindernisse prüfen",
    63: "Weg blockiert, fährt zur Station zurück",
    64: "Weg blockiert, fährt zur Station zurück",
    65: "Roboter steht in einem Sperrbereich",
    66: "Roboter steht in einem Sperrbereich",
    67: "Roboter steht in einem Sperrbereich",
    68: "Wischen beendet, Wischpads reinigen",
    69: "Wischpad während der Reinigung abgefallen",
    70: "Wischpad während der Reinigung abgefallen",
    71: "Wischpad dreht sich nicht mehr",
    72: "Wischpad dreht sich nicht mehr",
    74: "Wischpads konnten nicht angebracht werden",
    75: "Akku fast leer, Roboter schaltet sich ab",
    78: "Roboter steht in einem ausgeblendeten Bereich",
    82: "Boden zu rutschig",
    85: "Sitz der Wischpads prüfen",
    89: "Interner Fehler",
    91: "Roboter steckt zwischen Tischen und Stühlen fest",
    92: "Roboter steckt in einem engen Durchgang fest",
    93: "Roboter steckt an einer Stufe oder Schwelle fest",
    94: "Roboter steckt unter einem niedrigen Möbel fest",
    95: "Rampe mit Absturzgefahr erkannt",
    96: "Hindernis auf dem Weg",
    97: "Person oder Haustier auf dem Weg",
    98: "Roboter rutscht – Haupträder reinigen",
    99: "Roboter rutscht auf dem Teppich",
    101: "Staubbeutel voll oder Luftkanal verstopft",
    102: "Stationsdeckel offen oder Staubbeutel fehlt",
    103: "Stationsdeckel offen oder Staubbeutel fehlt",
    104: "Staubbeutel voll oder Luftkanal verstopft",
    105: "Frischwassertank fehlt",
    106: "Schmutzwassertank voll oder nicht eingesetzt",
    107: "Frischwassertank fast leer",
    108: "Schmutzwassertank voll oder nicht eingesetzt",
    109: "Schmutzwassertank verstopft",
    110: "Pumpe des Schmutzwassertanks gestört",
    111: "Waschplatte nicht richtig eingesetzt",
    112: "Wasserstand in der Waschplatte ungewöhnlich – Waschplatte reinigen",
    114: "Reinigung beendet, Waschplatte reinigen",
    116: "Frischwassertank fast leer",
    117: "Station hat keinen Strom",
    118: "Wasserstand im Schmutzwassertank zu hoch",
    119: "Wasserstand in der Waschplatte zu hoch",
    120: "Wischpad liegt nicht in der Station",
    121: "Staubbeutel voll oder Luftkanal verstopft",
    124: "Waschplatte arbeitet nicht",
    125: "Abpumpen des Schmutzwassers gestört",
    1000: "Rückkehr zur Station fehlgeschlagen"
};
/** Codes that report a finished job with a care reminder, not a malfunction. */
const XIAOMI_X20_PLUS_NOTICE_CODES = [68, 114];
/** Log line for a new fault code; unknown codes stay numeric so they can be looked up. */
function describeXiaomiX20PlusFault(code) {
    const kind = XIAOMI_X20_PLUS_NOTICE_CODES.includes(code) ? "notice" : "fault";
    return `Xiaomi X20+ reports ${kind} code ${code}: ${exports.XIAOMI_X20_PLUS_FAULTS[code] ?? "unknown meaning"}`;
}
/** Status the X20+ reports while the station cleans itself (robot outside, tray filled and drained). */
exports.XIAOMI_X20_PLUS_SELF_CLEAN_STATUS = 30;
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
/**
 * Transport of start, pause, dock and maintenance resets. The setting is missing in installations
 * older than 0.1.100, which used the cloud whenever a sign-in was stored; that stays the default.
 */
function getX20PlusButtonTransport(cloudControlEnabled, hasSession) {
    return cloudControlEnabled !== false && hasSession ? "cloud" : "local";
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
