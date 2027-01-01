"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RENAMED_CHANNELS = void 0;
exports.shouldRenameChannel = shouldRenameChannel;
exports.RENAMED_CHANNELS = [
    { id: "evePlus.status", oldName: "Status", newName: "EVE Plus Status" },
    { id: "x20Plus.status", oldName: "Status", newName: "X20+ Status" }
];
/**
 * Decides whether the adapter may rename an existing channel: only if it still has the name
 * the adapter gave it. A name chosen by the user (or a translated name object) is kept.
 */
function shouldRenameChannel(currentName, oldName, newName) {
    return typeof currentName === "string" && currentName === oldName && currentName !== newName;
}
