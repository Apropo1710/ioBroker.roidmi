/** Names of channels that were created with a name which does not tell the robots apart. */
export interface RenamedChannel {
  id: string;
  oldName: string;
  newName: string;
}

export const RENAMED_CHANNELS: readonly RenamedChannel[] = [
  { id: "evePlus.status", oldName: "Status", newName: "EVE Plus Status" },
  { id: "x20Plus.status", oldName: "Status", newName: "X20+ Status" }
];

/**
 * Decides whether the adapter may rename an existing channel: only if it still has the name
 * the adapter gave it. A name chosen by the user (or a translated name object) is kept.
 */
export function shouldRenameChannel(currentName: unknown, oldName: string | undefined, newName: string): boolean {
  return typeof currentName === "string" && currentName === oldName && currentName !== newName;
}
