/**
 * One-off status reads shortly after a control command.
 *
 * The regular status poll runs every pollIntervalSeconds (default 30 s), so a new robot state
 * (cleaning, paused, returning) could take up to a full interval to appear in ioBroker.
 * After an accepted control command the status is read once more after 5 s and 15 s.
 * This is not a poller: a new command restarts the two reads, nothing repeats on its own.
 */
export declare const FOLLOW_UP_POLL_DELAYS_MS: readonly number[];
export declare class FollowUpPoll {
    private readonly read;
    private readonly delaysMs;
    private timers;
    constructor(read: () => Promise<void> | void, delaysMs?: readonly number[]);
    /** Plan the follow-up reads for the command that was just accepted. */
    schedule(): void;
    cancel(): void;
    get pending(): number;
}
