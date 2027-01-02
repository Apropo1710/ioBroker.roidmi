/** Outcome of loading the room list of one robot from the Xiaomi Cloud. */
export type RoomLoadResult = { rooms: string[] } | { error: string };

/** Answer for the settings page button; "loaded" and "failed" are text keys in admin/jsonConfig.json. */
export function toRoomLoadAnswer(result: RoomLoadResult): { result: string; args: string[] } | { error: string; args: string[] } {
    return "error" in result
        ? { error: "failed", args: [result.error] }
        : { result: "loaded", args: [String(result.rooms.length), result.rooms.join(", ")] };
}

/** German sentence for the status line of the settings page. */
export function describeRoomLoad(label: string, result: RoomLoadResult): string {
    return "error" in result
        ? `${label}: Räume konnten nicht geladen werden (${result.error.replace(/\.$/, "")}).`
        : `${label}: ${result.rooms.length} Räume geladen.`;
}

/** Rooms are loaded automatically once a day; the check itself is local and needs no request. */
export const ROOM_LOAD_INTERVAL_MS = 24 * 60 * 60_000;
export const ROOM_LOAD_CHECK_INTERVAL_MS = 60 * 60_000;
export const ROOM_LOAD_START_DELAY_MS = 60_000;

/**
 * True if neither a successful load (ISO time from the state) nor an attempt since the adapter
 * start lies within the last day. A time in the future (changed clock) does not count.
 */
export function isRoomLoadDue(lastUpdate: unknown, lastAttemptMs: number | undefined, nowMs: number): boolean {
    const recent = (time: number): boolean => time <= nowMs && nowMs - time < ROOM_LOAD_INTERVAL_MS;
    if (lastAttemptMs !== undefined && recent(lastAttemptMs)) return false;
    return typeof lastUpdate !== "string" || !recent(Date.parse(lastUpdate));
}
