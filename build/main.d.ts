import { Adapter } from "@iobroker/adapter-core";
declare class RoidmiAdapter extends Adapter {
    private pollTimer?;
    private timingTimer?;
    private xiaomiPollTimer?;
    private xiaomiScheduleTimer?;
    private xiaomiPollRunning;
    /** Status reads shortly after accepted control commands (see lib/follow-up-poll). */
    private eveFollowUp?;
    private xiaomiFollowUp?;
    private xiaomiCommandRunning;
    private xiaomiClient?;
    private xiaomiRoomCleanTracker?;
    private x20CleanWater?;
    private readonly xiaomiMiioTrace;
    private stopping;
    private lastPollError;
    private commandRunning;
    private roomLoadTimer?;
    private readonly roomLoadAttempts;
    private readonly roomLoadsRunning;
    private cloudLoginRunning;
    private client?;
    private readonly cloudMapClient;
    private roomMapConfig?;
    private readonly lastKnownSettings;
    /** Connection state of the enabled robots; disabled robots are not listed. */
    private readonly enabledRobotConnection;
    constructor();
    private onReady;
    /**
     * Move the original single-Roidmi object tree and the first Xiaomi tree into
     * the per-device folders. Values and object metadata are retained. This runs
     * once naturally: only legacy paths are considered, never the new folders.
     */
    private migrateLegacyStateTree;
    /**
     * Independent read-only Xiaomi X20+ status poller. It has its own client,
     * connection states and timer so a Xiaomi failure cannot affect Roidmi.
     */
    private startXiaomiPolling;
    private applyRoomMapConfig;
    /** Create the channel of a room; follow a changed room name unless the user renamed the channel. */
    private ensureRoomChannel;
    /** Rename a channel only while it still has the name given by the adapter. IDs never change. */
    private renameChannel;
    /** Publish room profile values from the Xiaomi map archive. Called with every cloud map refresh. */
    private applyRoomProfiles;
    private onStateChange;
    /**
     * Updates one existing EVE Plus schedule on explicit request only.
     * The caller must provide the snapshot shown in the UI; a fresh device read
     * is compared before writing to avoid overwriting a concurrent app change.
     */
    private updateTimingSchedule;
    /**
     * Read the stored schedule JSON only when explicitly requested.
     * This is deliberately excluded from the fast status polling cycle.
     */
    private refreshTiming;
    private onMessage;
    private persistCloudSession;
    private clearPersistedCloudSession;
    /** Loads the X20+ room list from the saved Xiaomi Cloud map; the last room selection only on request. */
    private refreshXiaomiRooms;
    /** Rooms are loaded with the saved configuration; the objects of a robot exist only once it is set up. */
    private canLoadRooms;
    /**
     * Loads the rooms of each robot once a day. The time of the last load is kept in a state, so a
     * restart does not repeat it; after a failure the next attempt follows a day later.
     */
    private scheduleRoomAutoLoad;
    private loadDueRooms;
    /** Settings page button "load rooms from Xiaomi Cloud"; result and error are text keys in jsonConfig. */
    private handleCloudLoadRooms;
    private refreshCloudMap;
    private sendProperty;
    private sendAction;
    /**
     * The robot's current entry in the Xiaomi Cloud device list: matched by DID, or by the
     * configured IP address when no DID is set yet (first setup).
     */
    private lookupCloudDevice;
    /**
     * Admin button "take over token from Xiaomi Cloud": answers with the token as native value,
     * so the admin form fills the token field; the user saves to apply it.
     */
    private handleCloudFetchToken;
    private createTokenRefreshObjects;
    /**
     * Reads the robot's current miIO token from the Xiaomi Cloud device list (matched by DID)
     * and stores it encrypted in the instance configuration. Changing the configuration makes
     * js-controller restart the adapter, which then uses the new token. The token is never logged.
     */
    private refreshTokenFromCloud;
    /** After a consumable reset: read that consumable once, so the 100 % shows up within seconds. */
    private readBackX20PlusReset;
    /** Reads the X20+ status (2/1) locally; undefined if the robot does not answer. */
    private readXiaomiVacuumState;
    /**
     * Sends the station self-cleaning locally. A missing answer is retried, but only after the
     * robot has been read back as still docked, so a command that did arrive is never repeated.
     */
    private sendLocalStationSelfClean;
    /** Waits until a running X20+ status poll has finished, at most maxMs. */
    private waitForXiaomiPollIdle;
    private setRobotConnection;
    private static readonly CONNECTION_STATS_OBJECTS;
    private createConnectionStatsObjects;
    private loadConnectionStats;
    private createCleanWaterObjects;
    private updateCleanWater;
    private writeConnectionStats;
    private logAvailability;
    private onUnload;
}
export default RoidmiAdapter;
