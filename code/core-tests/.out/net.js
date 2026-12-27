"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Http = exports.HttpError = void 0;
const util_1 = require("./util");
class HttpError extends Error {
    constructor(status, url, body) {
        super(`HTTP ${status} from ${(0, util_1.hostOf)(url)}: ${body.slice(0, 200)}`);
        this.status = status;
        this.url = url;
        this.body = body;
    }
}
exports.HttpError = HttpError;
// Wikipedia and OpenStreetMap reject requests that don't identify the app. Put your email here.
const USER_AGENT = 'TripForge/1.0 (contact: venkatasushmaswarajkotari@gmail.com)';
/** fetch wrapper: timeout, retry with backoff on network errors / 429 / 5xx, and per-host request spacing (needed for Overpass). */
class Http {
    constructor(fetchFn = (u, i) => globalThis.fetch(u, i)) {
        this.fetchFn = fetchFn;
        this.next = {};
        /** 1 = real delays. Tests set 0 to skip rate-limit spacing and retry back-off. */
        this.timeScale = 1;
    }
    async json(url, o = {}) {
        const retries = o.retries ?? 2, host = (0, util_1.hostOf)(url);
        let lastErr;
        for (let attempt = 0; attempt <= retries; attempt++) {
            if (o.minIntervalMs) {
                const slot = Math.max(Date.now(), this.next[host] || 0);
                this.next[host] = slot + o.minIntervalMs * this.timeScale;
                if (slot > Date.now())
                    await (0, util_1.sleep)(slot - Date.now());
            }
            const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => ctrl.abort(), o.timeoutMs ?? 25000) : null;
            try {
                const res = await this.fetchFn(url, { method: o.method || 'GET', headers: { Accept: 'application/json', 'User-Agent': USER_AGENT, ...(o.headers || {}) }, body: o.body, signal: ctrl?.signal });
                const text = await res.text();
                if (res.status === 429 || res.status >= 500)
                    throw new HttpError(res.status, url, text);
                if (!res.ok) {
                    const e = new HttpError(res.status, url, text);
                    e.noRetry = true;
                    throw e;
                }
                try {
                    return JSON.parse(text);
                }
                catch {
                    throw new Error(`Invalid JSON from ${host} (it answered: ${text.replace(/\s+/g, ' ').slice(0, 90)})`);
                }
            }
            catch (e) {
                lastErr = e;
                if (e && e.noRetry)
                    throw e;
                if (attempt < retries)
                    await (0, util_1.sleep)(700 * 2 ** attempt * this.timeScale);
            }
            finally {
                if (timer)
                    clearTimeout(timer);
            }
        }
        throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
    }
}
exports.Http = Http;
