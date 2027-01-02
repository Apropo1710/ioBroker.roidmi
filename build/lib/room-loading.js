"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ROOM_LOAD_START_DELAY_MS = exports.ROOM_LOAD_CHECK_INTERVAL_MS = exports.ROOM_LOAD_INTERVAL_MS = void 0;
exports.toRoomLoadAnswer = toRoomLoadAnswer;
exports.describeRoomLoad = describeRoomLoad;
exports.isRoomLoadDue = isRoomLoadDue;
/** Answer for the settings page button; "loaded" and "failed" are text keys in admin/jsonConfig.json. */
function toRoomLoadAnswer(result) {
    return "error" in result
        ? { error: "failed", args: [result.error] }
        : { result: "loaded", args: [String(result.rooms.length), result.rooms.join(", ")] };
}
/** German sentence for the status line of the settings page. */
function describeRoomLoad(label, result) {
    return "error" in result
        ? `${label}: Räume konnten nicht geladen werden (${result.error.replace(/\.$/, "")}).`
        : `${label}: ${result.rooms.length} Räume geladen.`;
}
/** Rooms are loaded automatically once a day; the check itself is local and needs no request. */
exports.ROOM_LOAD_INTERVAL_MS = 24 * 60 * 60_000;
exports.ROOM_LOAD_CHECK_INTERVAL_MS = 60 * 60_000;
exports.ROOM_LOAD_START_DELAY_MS = 60_000;
/**
 * True if neither a successful load (ISO time from the state) nor an attempt since the adapter
 * start lies within the last day. A time in the future (changed clock) does not count.
 */
function isRoomLoadDue(lastUpdate, lastAttemptMs, nowMs) {
    const recent = (time) => time <= nowMs && nowMs - time < exports.ROOM_LOAD_INTERVAL_MS;
    if (lastAttemptMs !== undefined && recent(lastAttemptMs))
        return false;
    return typeof lastUpdate !== "string" || !recent(Date.parse(lastUpdate));
}
