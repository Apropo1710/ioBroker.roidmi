"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toRoomLoadAnswer = toRoomLoadAnswer;
/** Answer for the settings page button; "loaded" and "failed" are text keys in admin/jsonConfig.json. */
function toRoomLoadAnswer(result) {
    return "error" in result
        ? { error: "failed", args: [result.error] }
        : { result: "loaded", args: [String(result.rooms.length), result.rooms.join(", ")] };
}
