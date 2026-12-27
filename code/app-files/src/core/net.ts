import { hostOf, sleep } from './util';

export class HttpError extends Error {
  constructor(public status: number, public url: string, public body: string) {
    super(`HTTP ${status} from ${hostOf(url)}: ${body.slice(0, 200)}`);
  }
}

export interface HttpOpts { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number; retries?: number; minIntervalMs?: number }

// Wikipedia and OpenStreetMap reject requests that don't identify the app. Put your email here.
const USER_AGENT = 'TripForge/1.0 (contact: venkatasushmaswarajkotari@gmail.com)';

/** fetch wrapper: timeout, retry with backoff on network errors / 429 / 5xx, and per-host request spacing (needed for Overpass). */
export class Http {
  private next: Record<string, number> = {};
  /** 1 = real delays. Tests set 0 to skip rate-limit spacing and retry back-off. */
  timeScale = 1;
  constructor(private fetchFn: (url: string, init?: any) => Promise<any> = (u, i) => (globalThis as any).fetch(u, i)) {}

  async json(url: string, o: HttpOpts = {}): Promise<any> {
    const retries = o.retries ?? 2, host = hostOf(url);
    let lastErr: any;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (o.minIntervalMs) {
        const slot = Math.max(Date.now(), this.next[host] || 0);
        this.next[host] = slot + o.minIntervalMs * this.timeScale;
        if (slot > Date.now()) await sleep(slot - Date.now());
      }
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), o.timeoutMs ?? 25000) : null;
      try {
        const res = await this.fetchFn(url, { method: o.method || 'GET', headers: { Accept: 'application/json', 'User-Agent': USER_AGENT, ...(o.headers || {}) }, body: o.body, signal: ctrl?.signal });
        const text = await res.text();
        if (res.status === 429 || res.status >= 500) throw new HttpError(res.status, url, text);
        if (!res.ok) { const e = new HttpError(res.status, url, text); (e as any).noRetry = true; throw e; }
        try { return JSON.parse(text); } catch { throw new Error(`Invalid JSON from ${host} (it answered: ${text.replace(/\s+/g, ' ').slice(0, 90)})`); }
      } catch (e: any) {
        lastErr = e;
        if (e && e.noRetry) throw e;
        if (attempt < retries) await sleep(700 * 2 ** attempt * this.timeScale);
      } finally { if (timer) clearTimeout(timer); }
    }
    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
  }
}
