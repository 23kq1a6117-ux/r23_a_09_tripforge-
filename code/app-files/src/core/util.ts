export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371, rad = (d: number) => (d * Math.PI) / 180;
  const dp = rad(lat2 - lat1), dl = rad(lon2 - lon1);
  const a = Math.sin(dp / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// ---- dates: UTC-only helpers (no Intl / toLocale* because they behave differently on Hermes) ----
export function parseISO(d: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  if (!m) return NaN;
  return Date.UTC(+m[1], +m[2] - 1, +m[3]);
}
export const toISO = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => toISO(parseISO(iso) + n * 86400000);
export const daysBetween = (a: string, b: string) => Math.round((parseISO(b) - parseISO(a)) / 86400000);
export function dateRange(start: string, end: string): string[] {
  const out: string[] = [];
  for (let d = start; parseISO(d) <= parseISO(end); d = addDays(d, 1)) out.push(d);
  return out;
}
export const todayISO = () => toISO(Date.now());
export const hhmm = (min: number) => { const m = Math.max(0, Math.round(min)); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const minutesOf = (iso: string) => +iso.slice(11, 13) * 60 + +iso.slice(14, 16);

// ---- URLs ----
export const qs = (o: Record<string, string | number | boolean | undefined>) =>
  Object.entries(o).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&');
export const hostOf = (url: string) => (/^https?:\/\/([^/?#]+)/.exec(url) || [])[1] || '';
export const mapLink = (lat: number, lon: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
export const dirLink = (lat: number, lon: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;

export function stable(o: any): string {
  if (o === null || typeof o !== 'object') return JSON.stringify(o);
  if (Array.isArray(o)) return '[' + o.map(stable).join(',') + ']';
  return '{' + Object.keys(o).sort().map((k) => JSON.stringify(k) + ':' + stable(o[k])).join(',') + '}';
}
export const uid = () => Math.random().toString(36).slice(2, 10);
export const round2 = (n: number) => Math.round(n * 100) / 100;

// Fallback exchange rates (units per 1 INR), used only if the live FX call fails.
export const FALLBACK_FX: Record<string, number> = { INR: 1, USD: 0.0115, EUR: 0.0099, GBP: 0.0086, AED: 0.042, SGD: 0.0148, AUD: 0.0176, CAD: 0.016, JPY: 1.75, THB: 0.37 };
export const CURRENCIES = Object.keys(FALLBACK_FX);

/** True when a geocoding result is a whole country (not a city): a country has no single hotel market, so the app asks for a city. */
export const isCountryPlace = (p: { name: string; country?: string; admin?: string; isCountry?: boolean }) =>
  !!p.isCountry || (!p.admin && !!p.country && p.name.trim().toLowerCase() === p.country.trim().toLowerCase());
