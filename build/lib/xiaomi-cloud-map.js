"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.XiaomiCloudMapClient = exports.CLOUD_RENEWAL_FAILED = void 0;
exports.parseCloudDevices = parseCloudDevices;
exports.findCloudDevice = findCloudDevice;
const node_crypto_1 = require("node:crypto");
const roidmi_map_1 = require("./roidmi-map");
class CookieStore {
    values = new Map();
    add(headers) {
        // Node 20 exposes getSetCookie(). Keep the fallback for compatible runtimes,
        // while never logging cookie contents.
        const lines = typeof headers.getSetCookie === "function" ? headers.getSetCookie() : [headers.get("set-cookie") ?? ""];
        for (const line of lines) {
            const first = line.split(";")[0], index = first.indexOf("=");
            if (index > 0)
                this.values.set(first.slice(0, index).trim(), first.slice(index + 1).trim());
        }
    }
    header() { return [...this.values].map(([k, v]) => `${k}=${v}`).join("; "); }
    get(name) { return this.values.get(name); }
    delete(name) { this.values.delete(name); }
    export() { return [...this.values.entries()]; }
    restore(values) {
        this.values.clear();
        for (const [name, value] of values) {
            if (typeof name === "string" && typeof value === "string")
                this.values.set(name, value);
        }
    }
}
function rc4(key, input) {
    const s = new Uint8Array(256);
    for (let i = 0; i < 256; i++)
        s[i] = i;
    let j = 0;
    for (let i = 0; i < 256; i++) {
        j = (j + s[i] + key[i % key.length]) & 255;
        [s[i], s[j]] = [s[j], s[i]];
    }
    const out = Buffer.alloc(input.length);
    let i = 0;
    j = 0;
    for (let n = 0; n < input.length; n++) {
        i = (i + 1) & 255;
        j = (j + s[i]) & 255;
        [s[i], s[j]] = [s[j], s[i]];
        out[n] = input[n] ^ s[(s[i] + s[j]) & 255];
    }
    return out;
}
function crypt(signed, value, decode = false) {
    const input = decode ? Buffer.from([...Buffer.alloc(1024), ...value]) : Buffer.concat([Buffer.alloc(1024), value]);
    return rc4(Buffer.from(signed, "base64"), input).subarray(1024);
}
function signedNonce(security, nonce) {
    return (0, node_crypto_1.createHash)("sha256").update(Buffer.concat([Buffer.from(security, "base64"), Buffer.from(nonce, "base64")])).digest("base64");
}
function encSignature(url, method, signed, params) {
    const path = new URL(url).pathname.replace("/app/", "/");
    return (0, node_crypto_1.createHash)("sha1").update([method.toUpperCase(), path, ...Object.entries(params).map(([k, v]) => `${k}=${v}`), signed].join("&")).digest("base64");
}
/** Every failed renewal starts with this text; such a command never reached the robot. */
exports.CLOUD_RENEWAL_FAILED = "Xiaomi Cloud sign-in has expired and could not be renewed";
const SIGN_IN_AGAIN = "Please sign in again in the instance settings, tab 1 (Xiaomi account).";
class XiaomiCloudMapClient {
    renewal;
    cookies = new CookieStore();
    ssecurity = "";
    userId = "";
    serviceToken = "";
    cUserId = "";
    passToken = "";
    pendingFlag = "";
    pendingTrust = false;
    maskedDestination = "";
    agent = "Android-7.1.1-1.0.0-ROIDMIIOBROKER APP/xiaomi.smarthome APPV/62830";
    hasSession() { return Boolean(this.ssecurity && this.serviceToken && this.userId); }
    exportSession() {
        return JSON.stringify({
            cookies: this.cookies.export(), ssecurity: this.ssecurity, userId: this.userId,
            serviceToken: this.serviceToken, cUserId: this.cUserId, passToken: this.passToken
        });
    }
    restoreSession(serialized) {
        const value = JSON.parse(serialized);
        if (!Array.isArray(value.cookies) || typeof value.ssecurity !== "string" ||
            typeof value.userId !== "string" || typeof value.serviceToken !== "string" ||
            !value.ssecurity || !value.userId || !value.serviceToken) {
            throw new Error("Stored Xiaomi cloud session is incomplete");
        }
        const cookies = value.cookies.filter((entry) => Array.isArray(entry) && entry.length === 2 && typeof entry[0] === "string" && typeof entry[1] === "string");
        this.cookies.restore(cookies);
        this.ssecurity = value.ssecurity;
        this.userId = value.userId;
        this.serviceToken = value.serviceToken;
        this.cUserId = typeof value.cUserId === "string" ? value.cUserId : "";
        this.passToken = typeof value.passToken === "string" ? value.passToken : "";
    }
    clearSession() {
        this.cookies.restore([]);
        this.ssecurity = "";
        this.userId = "";
        this.serviceToken = "";
        this.cUserId = "";
        this.passToken = "";
        this.pendingFlag = "";
        this.pendingTrust = false;
        this.maskedDestination = "";
    }
    async callAction(country, action, onSessionChanged) {
        if (!this.hasSession())
            throw new Error("Xiaomi Cloud session is unavailable; sign in and complete verification first.");
        const base = `https://${country === "cn" ? "" : country + "."}api.io.mi.com/app`;
        const response = await this.api(base + "/miotspec/action", {
            data: JSON.stringify({ params: {
                    did: action.did, siid: action.siid, aiid: action.aiid, in: action.in ?? []
                } })
        }, onSessionChanged);
        return response?.result ?? response;
    }
    /** Read MIoT properties through Xiaomi Cloud on explicit request (never part of polling). */
    async getProperties(country, did, properties, onSessionChanged, datasource = 1) {
        if (!this.hasSession())
            throw new Error("Xiaomi Cloud session is unavailable; sign in and complete verification first.");
        if (!/^\d{1,20}$/.test(did))
            throw new Error("Xiaomi X20+ DID is invalid.");
        if (!properties.length)
            throw new Error("At least one MIoT property is required.");
        const base = `https://${country === "cn" ? "" : country + "."}api.io.mi.com/app`;
        const response = await this.api(base + "/v2/miotspec/prop/get", {
            data: JSON.stringify({
                datasource,
                params: properties.map(property => ({ did, siid: property.siid, piid: property.piid }))
            })
        }, onSessionChanged);
        return response?.result ?? response;
    }
    /** Write MIoT properties through Xiaomi Cloud on explicit user request (never part of polling). */
    async setProperties(country, did, properties, onSessionChanged) {
        if (!this.hasSession())
            throw new Error("Xiaomi Cloud session is unavailable; sign in and complete verification first.");
        if (!/^\d{1,20}$/.test(did))
            throw new Error("Xiaomi X20+ DID is invalid.");
        if (!properties.length)
            throw new Error("At least one MIoT property is required.");
        const base = `https://${country === "cn" ? "" : country + "."}api.io.mi.com/app`;
        const response = await this.api(base + "/v2/miotspec/prop/set", {
            data: JSON.stringify({
                params: properties.map(property => ({ did, siid: property.siid, piid: property.piid, value: property.value }))
            })
        }, onSessionChanged);
        return response?.result ?? response;
    }
    /** Read the newest live map-history frame (MIoT property 6.1), on explicit request only. */
    async fetchXiaomiLiveRoomSelection(country, did, onSessionChanged) {
        if (!this.hasSession())
            throw new Error("Xiaomi Cloud session is unavailable; sign in first.");
        if (!/^\d{1,20}$/.test(did))
            throw new Error("Xiaomi X20+ DID is invalid.");
        const base = `https://${country === "cn" ? "" : country + "."}api.io.mi.com/app`;
        const devices = await this.api(base + "/home/device_list", { data: '{"getVirtualModel":false,"getHuamiDevices":0}' }, onSessionChanged);
        const device = devices?.result?.list?.find((entry) => String(entry?.did) === did);
        if (!device)
            throw new Error("Xiaomi X20+ was not found in the Xiaomi Cloud device list.");
        const uid = String(device.uid ?? this.userId);
        const history = await this.api(base + "/user/get_user_device_data", {
            data: JSON.stringify({ uid, did, time_start: 0, time_end: 9999999999, limit: 20, key: "6.1", type: "prop" })
        }, onSessionChanged);
        if (!Array.isArray(history?.result))
            throw new Error("Xiaomi Cloud returned no live X20+ map history.");
        const entries = history.result
            .filter((entry) => Number.isFinite(Number(entry?.time)) && typeof entry?.value === "string")
            .sort((a, b) => Number(b.time) - Number(a.time));
        for (const entry of entries) {
            let payload = entry.value;
            if (typeof payload === "string" && payload.trim().startsWith("[")) {
                try {
                    payload = JSON.parse(payload);
                }
                catch {
                    continue;
                }
            }
            if (Array.isArray(payload))
                payload = payload[0];
            if (typeof payload !== "string" || !payload)
                continue;
            const { parseXiaomiLiveMapSelection } = await Promise.resolve().then(() => __importStar(require("./xiaomi-dreame-map")));
            return { timestamp: Number(entry.time) * 1000, segmentIds: parseXiaomiLiveMapSelection(payload) };
        }
        throw new Error("Xiaomi X20+ map history contains no decodable live frame.");
    }
    /** Read the current miIO tokens of the given devices from the Xiaomi Cloud device list (explicit request only). */
    /** All devices of the signed-in account that report a miIO token (current tokens, DID, model, local IP). */
    async fetchCloudDevices(country, onSessionChanged) {
        if (!this.hasSession())
            throw new Error("Xiaomi Cloud session is unavailable; sign in first.");
        const base = `https://${country === "cn" ? "" : country + "."}api.io.mi.com/app`;
        const devices = await this.api(base + "/home/device_list", { data: '{"getVirtualModel":false,"getHuamiDevices":0}' }, onSessionChanged);
        if (!Array.isArray(devices?.result?.list))
            throw new Error("Xiaomi Cloud did not return a device list.");
        return parseCloudDevices(devices.result.list);
    }
    /** Fetch the C102GL saved room map from Xiaomi FDS. This is explicit/manual and never part of polling. */
    async fetchXiaomiRooms(country, did, onSessionChanged) {
        if (!this.hasSession())
            throw new Error("Xiaomi Cloud session is unavailable; sign in via the EVE Plus cloud map first.");
        if (!/^\d{1,20}$/.test(did))
            throw new Error("Xiaomi X20+ DID is invalid.");
        const base = `https://${country === "cn" ? "" : country + "."}api.io.mi.com/app`;
        const devices = await this.api(base + "/home/device_list", { data: '{"getVirtualModel":false,"getHuamiDevices":0}' }, onSessionChanged);
        const device = devices?.result?.list?.find((entry) => String(entry?.did) === did);
        if (!device)
            throw new Error("Xiaomi X20+ was not found in the Xiaomi Cloud device list.");
        const uid = String(device.uid ?? this.userId);
        const history = await this.api(base + "/user/get_user_device_data", {
            data: JSON.stringify({ uid, did, time_start: 0, time_end: 9999999999, limit: 20, key: "6.3", type: "prop" })
        }, onSessionChanged);
        const entries = history?.result;
        if (!Array.isArray(entries))
            throw new Error("Xiaomi Cloud returned no X20+ map history.");
        const announcements = entries
            .filter((entry) => typeof entry?.value === "string" && entry.value.trim())
            .sort((a, b) => Number(b.time ?? 0) - Number(a.time ?? 0));
        if (!announcements.length)
            throw new Error("Xiaomi X20+ has not announced a saved FDS map yet.");
        const { parseXiaomiFdsAnnouncement, parseXiaomiDreameFdsMap } = await Promise.resolve().then(() => __importStar(require("./xiaomi-dreame-map")));
        const object = parseXiaomiFdsAnnouncement(announcements[0].value);
        let file;
        try {
            file = await this.api(base + "/v2/home/get_interim_file_url_pro", { data: JSON.stringify({ obj_name: object.objectName }) }, onSessionChanged);
            if (file?.code === -8)
                throw new Error("no fileStorageConfig");
        }
        catch {
            file = await this.api(base + "/v2/home/get_interim_file_url", { data: JSON.stringify({ obj_name: object.objectName }) }, onSessionChanged);
        }
        const url = file?.result?.url;
        if (typeof url !== "string" || !url)
            throw new Error("Xiaomi Cloud did not return a signed X20+ map URL.");
        const response = await this.request(url);
        if (!response.ok)
            throw new Error("X20+ FDS map download failed (HTTP " + response.status + ").");
        const body = Buffer.from(await response.arrayBuffer());
        if (!body.length || body.length > 8 * 1024 * 1024)
            throw new Error("X20+ FDS map file size is invalid.");
        return parseXiaomiDreameFdsMap(body, object.suffix);
    }
    /**
     * Signs in to the Xiaomi Cloud unless a session exists. The first sign-in usually needs a
     * verification code (e-mail or SMS); the session is then persisted via onSessionChanged.
     */
    async signIn(o, verificationCode, onProgress, onSessionChanged) {
        if (!o.username.trim() || !o.password)
            throw new Error("Xiaomi cloud username and password are required");
        if (!this.serviceToken || !this.ssecurity) {
            if (this.pendingFlag) {
                if (!verificationCode?.trim())
                    throw new Error("XIAOMI_2FA_CODE:Enter the verification code sent by Xiaomi.");
                const method = this.pendingFlag === "8" ? "Email" : "Phone";
                // Xiaomi's reference flow uses the exact URL-encoded _flag/ticket/trust fields
                // and the identity_session cookie established by identity/list.
                const verify = await this.request("https://account.xiaomi.com/identity/auth/verify" + method, {
                    method: "POST",
                    body: new URLSearchParams({ _flag: this.pendingFlag, ticket: verificationCode.trim(), trust: this.pendingTrust ? "true" : "false", _json: "true" }).toString(),
                    headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: this.identityCookie() }
                });
                const verified = this.json(await verify.text());
                if (typeof verified.location !== "string" || !verified.location) {
                    throw new Error("Xiaomi rejected the verification code. Please request a new code.");
                }
                await this.finishLogin(verified.location);
                if (onSessionChanged)
                    await onSessionChanged();
                this.pendingFlag = "";
            }
            else {
                // Use Xiaomi's returned qs/callback/sid values instead of hard-coded
                // equivalents, and provide the deviceId cookie expected by Xiaomi.
                const deviceId = (0, node_crypto_1.randomBytes)(8).toString("hex");
                onProgress?.("Xiaomi-Anmeldung: Login wird initialisiert …");
                const first = await this.request("https://account.xiaomi.com/pass/serviceLogin?_json=true&sid=xiaomiio", {
                    headers: { Cookie: `userId=${encodeURIComponent(o.username)}; deviceId=${deviceId}` }
                });
                const init = this.json(await first.text());
                if (typeof init._sign !== "string" || typeof init.sid !== "string" || typeof init.callback !== "string" || typeof init.qs !== "string") {
                    throw new Error("Xiaomi login initialization response was incomplete");
                }
                const fields = new URLSearchParams({
                    _json: "true",
                    hash: (0, node_crypto_1.createHash)("md5").update(o.password).digest("hex").toUpperCase(),
                    sid: init.sid,
                    callback: init.callback,
                    _sign: init._sign,
                    qs: init.qs,
                    user: o.username
                });
                onProgress?.("Xiaomi-Anmeldung: Zugangsdaten werden geprüft …");
                const login = await this.request("https://account.xiaomi.com/pass/serviceLoginAuth2", {
                    method: "POST",
                    body: fields.toString(),
                    headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: `deviceId=${deviceId}` }
                });
                const auth = this.json(await login.text());
                if (typeof auth.notificationUrl === "string") {
                    await this.startTwoFactor(auth.notificationUrl, onProgress);
                    throw new Error("XIAOMI_2FA_CODE:Bestätigungscode wurde an " + this.maskedDestination + " gesendet. Bitte den Code im Adapter-Admin eingeben und anschließend Schritt 2 ausführen.");
                }
                if (typeof auth.location !== "string" || !auth.location) {
                    throw new Error("Xiaomi login failed. Check account, password and region.");
                }
                if (typeof auth.ssecurity === "string")
                    this.ssecurity = auth.ssecurity;
                if (typeof auth.userId === "string" || typeof auth.userId === "number")
                    this.userId = String(auth.userId);
                if (typeof auth.passToken === "string")
                    this.passToken = auth.passToken;
                await this.finishLogin(auth.location);
                if (onSessionChanged)
                    await onSessionChanged();
            }
        }
        if (!this.serviceToken || !this.ssecurity || !this.userId) {
            const missing = [!this.ssecurity && "ssecurity", !this.serviceToken && "serviceToken", !this.userId && "userId"].filter(Boolean).join(", ");
            throw new Error("Xiaomi login session is incomplete (missing " + missing + ")");
        }
    }
    async fetchMap(o, verificationCode, onProgress, onSessionChanged) {
        if (!o.mapName.trim())
            throw new Error("Xiaomi cloud map name is required");
        await this.signIn(o, verificationCode, onProgress, onSessionChanged);
        const base = `https://${o.country === "cn" ? "" : o.country + "."}api.io.mi.com/app`;
        const devices = await this.api(base + "/home/device_list", { data: '{"getVirtualModel":false,"getHuamiDevices":0}' });
        const list = devices?.result?.list;
        if (!Array.isArray(list))
            throw new Error("Xiaomi cloud did not return a device list");
        const device = list.find((d) => typeof d.token === "string" && d.token.toLowerCase() === o.token.toLowerCase());
        if (!device)
            throw new Error("Roidmi device was not found in this Xiaomi account / region");
        const deviceId = String(device.did), userId = String(device.uid ?? this.userId);
        const file = await this.api(base + "/v2/home/get_interim_file_url", { data: JSON.stringify({ obj_name: `${userId}/${deviceId}/${o.mapName}` }) });
        if (typeof file?.result?.url !== "string")
            throw new Error("Xiaomi cloud did not provide a map download URL");
        const archiveResponse = await this.request(file.result.url);
        const archive = Buffer.from(await archiveResponse.arrayBuffer());
        if (!archive.length || archive.length > 20 * 1024 * 1024)
            throw new Error("Downloaded map archive has an invalid size");
        return { metadata: (0, roidmi_map_1.parseRoidmiMapArchive)(archive), mapName: o.mapName, deviceId, userId };
    }
    identityCookie() {
        const value = this.cookies.get("identity_session");
        if (!value)
            throw new Error("Xiaomi 2FA session expired. Start the cloud login again.");
        return "identity_session=" + value;
    }
    async startTwoFactor(notificationUrl, onProgress) {
        const listUrl = notificationUrl.replace("/fe/service/identity/authStart", "/identity/list");
        onProgress?.("Xiaomi 2FA: Bestätigungsmethoden werden abgefragt …");
        const listResponse = await this.request(listUrl);
        const list = this.json(await listResponse.text());
        const flag = String(list.flag ?? (Array.isArray(list.options) ? list.options[0] : ""));
        const identitySession = this.cookies.get("identity_session");
        if ((flag !== "4" && flag !== "8") || !identitySession) {
            const reason = (flag !== "4" && flag !== "8") ? "verification method missing" : "identity session missing";
            throw new Error("Xiaomi 2FA response incomplete (" + reason + ").");
        }
        this.pendingFlag = flag;
        // Only request Xiaomi trusted-device handling when the account explicitly exposes it.
        this.pendingTrust = list.trustCheckBox === true || list.trustCheckBox === "true";
        const method = flag === "8" ? "Email" : "Phone";
        const cookieHeader = "identity_session=" + identitySession;
        onProgress?.("Xiaomi 2FA: " + (flag === "8" ? "E-Mail-Adresse" : "Telefonnummer") + " wird ermittelt …");
        const optionsResponse = await this.request("https://account.xiaomi.com/identity/auth/verify" + method + "?_flag=" + flag + "&_json=true", {
            headers: { Cookie: cookieHeader }
        });
        const options = this.json(await optionsResponse.text());
        this.maskedDestination = String(flag === "8" ? options.maskedEmail ?? "your email" : options.maskedPhone ?? "your phone");
        onProgress?.("Xiaomi 2FA: Codeversand wird bei Xiaomi angefordert …");
        // Preserve the complete ticket request used by the earlier working adapter flow.
        // Xiaomi requires the optional ick cookie and the empty icode field on this endpoint.
        const sendCookies = this.cookies.get("ick")
            ? cookieHeader + "; ick=" + this.cookies.get("ick")
            : cookieHeader;
        const sent = await this.request("https://account.xiaomi.com/identity/auth/send" + method + "Ticket", {
            method: "POST",
            body: new URLSearchParams({ _json: "true", _flag: flag, icode: "", retry: "0" }).toString(),
            headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: sendCookies }
        });
        const result = this.json(await sent.text());
        if (typeof result.captchaURL === "string" && result.captchaURL) {
            throw new Error("Xiaomi requires a CAPTCHA before sending the verification code (code " + String(result.code ?? "unknown") + ").");
        }
        if (result.code !== 0) {
            // Xiaomi's tips field is the only useful server-side explanation for
            // several otherwise opaque account errors. Keep it short and strip markup.
            const tips = typeof result.tips === "string"
                ? result.tips.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 240)
                : "";
            throw new Error("Xiaomi could not send the verification code (code " + String(result.code ?? "unknown") + ")" + (tips ? ": " + tips : "."));
        }
        onProgress?.("Xiaomi hat den Codeversand angenommen. Ziel: " + this.maskedDestination + ". Bitte Posteingang und Spam prüfen.");
    }
    async finishLogin(location) {
        // request() walks redirects manually, retaining every Set-Cookie and
        // Extension-Pragma header. This mirrors go2rtc's response history scan.
        await this.request(location);
        this.userId = this.cookies.get("userId") ?? this.userId;
        this.cUserId = this.cookies.get("cUserId") ?? this.cUserId;
        this.serviceToken = this.cookies.get("serviceToken") ?? "";
        this.passToken = this.cookies.get("passToken") ?? this.passToken;
        const missing = [!this.ssecurity && "ssecurity", !this.serviceToken && "serviceToken", !this.userId && "userId"];
        if (missing.some(Boolean)) {
            throw new Error("Xiaomi verification completed but session data is incomplete (missing " + missing.filter(Boolean).join(", ") + ").");
        }
    }
    /**
     * Xiaomi serviceToken is not permanent. Renew it using the long-lived
     * account passToken before falling back to a password/2FA login.
     * This is the same flow used by current Xiaomi cloud integrations.
     * Both robots share the session, so simultaneous requests share one renewal.
     */
    async renewSessionWithPassToken(onSessionChanged) {
        this.renewal ??= this.runSessionRenewal().finally(() => { this.renewal = undefined; });
        await this.renewal;
        if (onSessionChanged)
            await onSessionChanged();
    }
    async runSessionRenewal() {
        if (!this.userId || !this.passToken) {
            throw new Error(`${exports.CLOUD_RENEWAL_FAILED} (no passToken stored). ${SIGN_IN_AGAIN}`);
        }
        const previous = this.exportSession();
        let step = "account check", renewedPassToken = "";
        try {
            // Without this, a renewal that yields no new token would silently keep the expired one.
            this.cookies.delete("serviceToken");
            const response = await this.request("https://account.xiaomi.com/pass/serviceLogin?sid=xiaomiio&_json=true", {
                headers: {
                    Cookie: `userId=${encodeURIComponent(this.userId)}; passToken=${encodeURIComponent(this.passToken)}`
                }
            });
            const auth = this.json(await response.text());
            // A rejected passToken is answered with an error code and the location of the login page.
            if (auth.code !== undefined && auth.code !== 0) {
                throw new Error("passToken rejected, code " + String(auth.code));
            }
            if (typeof auth.location !== "string" || !auth.location)
                throw new Error("passToken rejected");
            if (typeof auth.ssecurity === "string")
                this.ssecurity = auth.ssecurity;
            if (typeof auth.userId === "string" || typeof auth.userId === "number")
                this.userId = String(auth.userId);
            if (typeof auth.passToken === "string" && auth.passToken)
                this.passToken = renewedPassToken = auth.passToken;
            step = "service token request";
            await this.finishLogin(auth.location);
        }
        catch (error) {
            this.restoreSession(previous);
            if (renewedPassToken)
                this.passToken = renewedPassToken;
            const reason = error instanceof Error ? error.message : String(error);
            const temporary = /HTTP 5\d\d|HTTP 429|fetch failed|timeout|timed out/i.test(reason);
            throw new Error(`${exports.CLOUD_RENEWAL_FAILED} (${step}: ${reason.replace(/\.$/, "")}). ` +
                (temporary ? "Xiaomi Cloud is not reachable at the moment; try again later." : SIGN_IN_AGAIN));
        }
    }
    async api(url, params, onSessionChanged, allowRefresh = true) {
        const millis = Date.now();
        const nonce = Buffer.concat([
            (0, node_crypto_1.randomBytes)(8),
            Buffer.from(Math.floor(millis / 60000).toString(16).padStart(8, "0"), "hex")
        ]).toString("base64");
        const signed = signedNonce(this.ssecurity, nonce);
        const enc = { ...params };
        enc.rc4_hash__ = encSignature(url, "POST", signed, enc);
        for (const [k, v] of Object.entries(enc))
            enc[k] = crypt(signed, Buffer.from(v)).toString("base64");
        const signature = encSignature(url, "POST", signed, enc);
        const query = new URLSearchParams({ ...enc, signature, ssecurity: this.ssecurity, _nonce: nonce });
        const cookieHeader = [
            `userId=${this.userId}`,
            ...(this.cUserId ? [`cUserId=${this.cUserId}`] : []),
            `yetAnotherServiceToken=${this.serviceToken}`,
            `serviceToken=${this.serviceToken}`,
            "locale=en_GB", "timezone=GMT+01:00", "channel=MI_APP_STORE"
        ].join("; ");
        let response;
        try {
            response = await this.request(url + "?" + query.toString(), {
                method: "POST",
                headers: {
                    "Accept-Encoding": "identity",
                    "Content-Type": "application/x-www-form-urlencoded",
                    "x-xiaomi-protocal-flag-cli": "PROTOCAL-HTTP2",
                    "MIOT-ENCRYPT-ALGORITHM": "ENCRYPT-RC4",
                    Cookie: cookieHeader
                }
            });
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            if (allowRefresh && /HTTP 401|HTTP 403/.test(message)) {
                await this.renewSessionWithPassToken(onSessionChanged);
                return this.api(url, params, onSessionChanged, false);
            }
            if (/HTTP 401/.test(message))
                throw new Error(`Xiaomi Cloud refused the request right after renewing the sign-in (HTTP 401). ${SIGN_IN_AGAIN}`);
            throw error;
        }
        const plain = crypt(signed, Buffer.from(await response.text(), "base64"), true).toString("utf8");
        let parsed;
        try {
            parsed = JSON.parse(plain);
        }
        catch {
            throw new Error("Xiaomi cloud returned an unreadable encrypted response");
        }
        const authExpired = parsed?.code === 2 || parsed?.code === 3 ||
            parsed?.message === "SERVICETOKEN_EXPIRED" ||
            parsed?.message === "auth err";
        if (authExpired && !allowRefresh) {
            throw new Error(`Xiaomi Cloud refused the request right after renewing the sign-in (code ${String(parsed?.code)}). ${SIGN_IN_AGAIN}`);
        }
        if (authExpired) {
            await this.renewSessionWithPassToken(onSessionChanged);
            return this.api(url, params, onSessionChanged, false);
        }
        if (parsed?.code !== 0) {
            throw new Error("Xiaomi cloud API request failed (code " + String(parsed?.code ?? "unknown") + ").");
        }
        return parsed;
    }
    async request(url, init = {}) {
        const headers = new Headers(init.headers);
        headers.set("User-Agent", this.agent);
        const cookie = this.cookies.header();
        if (cookie && !headers.has("Cookie"))
            headers.set("Cookie", cookie);
        let current = url;
        let requestInit = { ...init };
        for (let hop = 0; hop < 10; hop++) {
            const response = await fetch(current, { ...requestInit, headers, redirect: "manual", signal: AbortSignal.timeout(15000) });
            this.cookies.add(response.headers);
            // Preserve all account and STS cookies; Xiaomi can place security
            // state on a non-final redirect response.
            const extension = response.headers.get("Extension-Pragma");
            if (extension) {
                try {
                    const parsed = JSON.parse(extension);
                    if (typeof parsed.ssecurity === "string")
                        this.ssecurity = parsed.ssecurity;
                }
                catch {
                    throw new Error("Xiaomi returned an invalid cloud security header");
                }
            }
            if ([301, 302, 303, 307, 308].includes(response.status)) {
                const location = response.headers.get("location");
                if (!location)
                    throw new Error("Xiaomi authentication redirect had no location");
                current = new URL(location, current).toString();
                if (response.status === 303 || ((response.status === 301 || response.status === 302) && requestInit.method === "POST")) {
                    requestInit = { ...requestInit, method: "GET", body: undefined };
                }
                const updatedCookie = this.cookies.header();
                if (updatedCookie)
                    headers.set("Cookie", updatedCookie);
                continue;
            }
            if (!response.ok)
                throw new Error(`Xiaomi cloud request failed (HTTP ${response.status})`);
            return response;
        }
        throw new Error("Xiaomi authentication redirected too many times");
    }
    json(text) {
        try {
            return JSON.parse(text.replace(/^&&&START&&&/, ""));
        }
        catch {
            throw new Error("Xiaomi account returned an invalid login response");
        }
    }
}
exports.XiaomiCloudMapClient = XiaomiCloudMapClient;
/**
 * Picks the current miIO token for each requested DID from a Xiaomi Cloud
 * home/device_list result. Entries without a valid 32-hex token are ignored.
 */
function parseCloudDevices(list) {
    const result = [];
    if (!Array.isArray(list))
        return result;
    for (const entry of list) {
        if (!entry || typeof entry !== "object")
            continue;
        const record = entry;
        const did = String(record.did ?? "");
        const token = typeof record.token === "string" ? record.token.toLowerCase() : "";
        if (!/^\d{1,20}$/.test(did) || !/^[0-9a-f]{32}$/.test(token))
            continue;
        result.push({
            did,
            token,
            model: typeof record.model === "string" ? record.model : "",
            localIp: typeof record.localip === "string" ? record.localip : ""
        });
    }
    return result;
}
/**
 * The robot in the cloud device list: by DID when one is configured, otherwise by its local IP
 * (first setup without a known DID). An IP match must be unambiguous.
 */
function findCloudDevice(devices, did, ip) {
    if (did)
        return devices.find((device) => device.did === did);
    if (!ip)
        return undefined;
    const matches = devices.filter((device) => device.localIp === ip);
    return matches.length === 1 ? matches[0] : undefined;
}
