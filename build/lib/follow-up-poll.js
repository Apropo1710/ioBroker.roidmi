"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FollowUpPoll = exports.FOLLOW_UP_POLL_DELAYS_MS = void 0;
/**
 * One-off status reads shortly after a control command.
 *
 * The regular status poll runs every pollIntervalSeconds (default 30 s), so a new robot state
 * (cleaning, paused, returning) could take up to a full interval to appear in ioBroker.
 * After an accepted control command the status is read once more after 5 s and 15 s.
 * This is not a poller: a new command restarts the two reads, nothing repeats on its own.
 */
exports.FOLLOW_UP_POLL_DELAYS_MS = [5000, 15000];
class FollowUpPoll {
    read;
    delaysMs;
    timers = [];
    constructor(read, delaysMs = exports.FOLLOW_UP_POLL_DELAYS_MS) {
        this.read = read;
        this.delaysMs = delaysMs;
    }
    /** Plan the follow-up reads for the command that was just accepted. */
    schedule() {
        this.cancel();
        this.timers = this.delaysMs.map((delay) => setTimeout(() => {
            void Promise.resolve().then(this.read).catch(() => undefined);
        }, delay));
    }
    cancel() {
        for (const timer of this.timers)
            clearTimeout(timer);
        this.timers = [];
    }
    get pending() {
        return this.timers.length;
    }
}
exports.FollowUpPoll = FollowUpPoll;
