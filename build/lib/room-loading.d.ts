/** Outcome of loading the room list of one robot from the Xiaomi Cloud. */
export type RoomLoadResult = {
    rooms: string[];
} | {
    error: string;
};
/** Answer for the settings page button; "loaded" and "failed" are text keys in admin/jsonConfig.json. */
export declare function toRoomLoadAnswer(result: RoomLoadResult): {
    result: string;
    args: string[];
} | {
    error: string;
    args: string[];
};
/** German sentence for the status line of the settings page. */
export declare function describeRoomLoad(label: string, result: RoomLoadResult): string;
/** Rooms are loaded automatically once a day; the check itself is local and needs no request. */
export declare const ROOM_LOAD_INTERVAL_MS: number;
export declare const ROOM_LOAD_CHECK_INTERVAL_MS: number;
export declare const ROOM_LOAD_START_DELAY_MS = 60000;
/**
 * True if neither a successful load (ISO time from the state) nor an attempt since the adapter
 * start lies within the last day. A time in the future (changed clock) does not count.
 */
export declare function isRoomLoadDue(lastUpdate: unknown, lastAttemptMs: number | undefined, nowMs: number): boolean;
