/**
 * Classifies short outages of a robot so the log names the actual cause.
 *
 * Background: the miIO handshake carries a device stamp that counts seconds since the
 * device's network stack started. If a fresh handshake reports a stamp clearly smaller
 * than the previous stamp plus the elapsed wall-clock time, the device has restarted.
 * Both robots restart on their own from time to time (the X20+ once per night); they
 * are unreachable for about 30 seconds while doing so.
 */
export interface StampObservation {
    /** Device stamp from a fresh handshake (seconds since device start). */
    stamp: number;
    /** Wall-clock time of the observation in milliseconds. */
    at: number;
}
export interface DeviceRestart {
    /** Estimated wall-clock time of the device start in milliseconds. */
    startedAt: number;
    /** Device uptime at the time of detection in seconds. */
    uptimeSeconds: number;
}
/** Allowed deviation between the device clock and the host clock before a restart is assumed. */
export declare const RESTART_TOLERANCE_SECONDS = 60;
/**
 * Returns the detected restart when the current stamp is clearly lower than the
 * previous stamp advanced by the elapsed time; otherwise undefined.
 */
export declare function detectDeviceRestart(previous: StampObservation | undefined, current: StampObservation, toleranceSeconds?: number): DeviceRestart | undefined;
export type AvailabilityEvent = {
    level: "none";
} | {
    level: "debug" | "info" | "warn";
    message: string;
};
/**
 * Tracks one robot's poll results and decides what to log.
 *
 * - A single failed poll is not logged as a warning right away. The decision is made
 *   at the next poll: if that poll succeeds and the device has restarted, the outage is
 *   reported as info; without a restart it is reported as a warning (as before).
 * - If the next poll fails as well, a warning is logged once for the whole outage, and
 *   recovery is reported as info.
 */
/** Outages shorter than this are logged at debug level only; the statistics still count them. */
export declare const OUTAGE_WARN_AFTER_MS: number;
export declare class OutageReporter {
    private readonly deviceName;
    private readonly warnAfterMs;
    private outage?;
    constructor(deviceName: string, warnAfterMs?: number);
    /** True while an outage is open (at least one failed poll since the last success). */
    get isOutageOpen(): boolean;
    /**
     * True while the robot should be shown as disconnected: it has never answered since
     * the adapter start, or the current outage has lasted at least the warning threshold.
     * Short outages keep the last connection state, like the vendor apps do.
     */
    isDisconnected(succeededSinceStart: boolean, now?: number): boolean;
    onPollFailed(message: string, now?: number): AvailabilityEvent;
    onPollSucceeded(restart: DeviceRestart | undefined, now?: number): AvailabilityEvent;
}
/** Upper bound for the pause between retries after failed polls. */
export declare const MAX_RETRY_DELAY_MS = 60000;
/**
 * Delay before the next poll: the normal interval after a success; after failures the
 * interval doubles per failure but stays at most one minute (or the normal interval if
 * that is longer), so a robot that is back is noticed quickly.
 */
export declare function nextPollDelayMs(intervalMs: number, consecutiveFailures: number): number;
/**
 * The instance is connected when at least one robot is enabled and every enabled
 * robot is reachable. Disabled robots are not part of the map.
 */
export declare function isInstanceConnected(enabledRobots: Record<string, boolean>): boolean;
/** Events older than this are discarded. */
export declare const STATS_RETENTION_MS: number;
/** Upper bound per event list, protects the persisted JSON during long outages. */
export declare const STATS_MAX_EVENTS = 5000;
export interface ConnectionStatsSnapshot {
    timeouts24h: number;
    timeouts7d: number;
    failedPolls24h: number;
    failedPolls7d: number;
    restarts24h: number;
    restarts7d: number;
    lastRestart: string;
}
export interface ConnectionStatsEvents {
    timeouts: number[];
    failedPolls: number[];
    restarts: number[];
}
/**
 * Per-robot connection counters over rolling windows (last 24 hours, last 7 days).
 * A rolling window always covers the evening and night before, whenever it is read.
 * Event timestamps are kept for 7 days and can be persisted as JSON.
 */
export declare class ConnectionStats {
    private readonly events;
    private lastRestart;
    constructor(seed?: {
        events?: Partial<ConnectionStatsEvents>;
        lastRestart?: string;
    }, now?: number);
    /** Parses the persisted JSON; invalid content yields empty lists. */
    static fromJson(json: unknown, lastRestart?: string, now?: number): ConnectionStats;
    private prune;
    /** One request that ran into a timeout (also when the retry succeeded). */
    recordTimeout(now?: number): void;
    /** One poll that failed after its retry. */
    recordFailedPoll(now?: number): void;
    recordRestart(restart: DeviceRestart, now?: number): void;
    snapshot(now?: number): ConnectionStatsSnapshot;
    toJson(): string;
}
/** Marker appended to a retry error when the device answered the handshake but not the request. */
export declare const HANDSHAKE_ONLY_MARK = "device answered the handshake but not the request";
/**
 * True if a miIO trace shows a successful handshake followed by a timeout of the
 * encrypted request. Typical cause besides radio loss: the token changed, e.g.
 * after the robot's WLAN was reconfigured in the vendor app.
 */
export declare function answersHandshakeOnly(trace: readonly string[]): boolean;
/** Log hint for persistent handshake-only failures. */
export declare function tokenHint(robot: "evePlus" | "x20Plus", message: string, succeededSinceStart: boolean): string;
