/** Outcome of loading the room list of one robot from the Xiaomi Cloud. */
export type RoomLoadResult = { rooms: string[] } | { error: string };

/** Answer for the settings page button; "loaded" and "failed" are text keys in admin/jsonConfig.json. */
export function toRoomLoadAnswer(result: RoomLoadResult): { result: string; args: string[] } | { error: string; args: string[] } {
    return "error" in result
        ? { error: "failed", args: [result.error] }
        : { result: "loaded", args: [String(result.rooms.length), result.rooms.join(", ")] };
}
