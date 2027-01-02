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
