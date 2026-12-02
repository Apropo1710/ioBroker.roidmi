/**
 * One-off status reads shortly after a control command.
 *
 * The regular status poll runs every pollIntervalSeconds (default 30 s), so a new robot state
 * (cleaning, paused, returning) could take up to a full interval to appear in ioBroker.
 * After an accepted control command the status is read once more after 5 s and 15 s.
 * This is not a poller: a new command restarts the two reads, nothing repeats on its own.
 */
export const FOLLOW_UP_POLL_DELAYS_MS: readonly number[] = [5000, 15000];

export class FollowUpPoll {
    private timers: ReturnType<typeof setTimeout>[] = [];

    public constructor(
        private readonly read: () => Promise<void> | void,
        private readonly delaysMs: readonly number[] = FOLLOW_UP_POLL_DELAYS_MS
    ) {}

    /** Plan the follow-up reads for the command that was just accepted. */
    public schedule(): void {
        this.cancel();
        this.timers = this.delaysMs.map((delay) => setTimeout(() => {
            void Promise.resolve().then(this.read).catch(() => undefined);
        }, delay));
    }

    public cancel(): void {
        for (const timer of this.timers) clearTimeout(timer);
        this.timers = [];
    }

    public get pending(): number {
        return this.timers.length;
    }
}
