"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isCountryPlace = exports.CURRENCIES = exports.FALLBACK_FX = exports.round2 = exports.uid = exports.dirLink = exports.mapLink = exports.hostOf = exports.qs = exports.minutesOf = exports.hhmm = exports.todayISO = exports.daysBetween = exports.addDays = exports.toISO = exports.sleep = void 0;
exports.haversineKm = haversineKm;
exports.parseISO = parseISO;
exports.dateRange = dateRange;
exports.stable = stable;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
exports.sleep = sleep;
function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371, rad = (d) => (d * Math.PI) / 180;
    const dp = rad(lat2 - lat1), dl = rad(lon2 - lon1);
    const a = Math.sin(dp / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dl / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
}
// ---- dates: UTC-only helpers (no Intl / toLocale* because they behave differently on Hermes) ----
function parseISO(d) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
    if (!m)
        return NaN;
    return Date.UTC(+m[1], +m[2] - 1, +m[3]);
}
const toISO = (ms) => new Date(ms).toISOString().slice(0, 10);
exports.toISO = toISO;
const addDays = (iso, n) => (0, exports.toISO)(parseISO(iso) + n * 86400000);
exports.addDays = addDays;
const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 86400000);
exports.daysBetween = daysBetween;
function dateRange(start, end) {
    const out = [];
    for (let d = start; parseISO(d) <= parseISO(end); d = (0, exports.addDays)(d, 1))
        out.push(d);
    return out;
}
const todayISO = () => (0, exports.toISO)(Date.now());
exports.todayISO = todayISO;
const hhmm = (min) => { const m = Math.max(0, Math.round(min)); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
exports.hhmm = hhmm;
const minutesOf = (iso) => +iso.slice(11, 13) * 60 + +iso.slice(14, 16);
exports.minutesOf = minutesOf;
// ---- URLs ----
const qs = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&');
exports.qs = qs;
const hostOf = (url) => (/^https?:\/\/([^/?#]+)/.exec(url) || [])[1] || '';
exports.hostOf = hostOf;
const mapLink = (lat, lon) => `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
exports.mapLink = mapLink;
const dirLink = (lat, lon) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
exports.dirLink = dirLink;
function stable(o) {
    if (o === null || typeof o !== 'object')
        return JSON.stringify(o);
    if (Array.isArray(o))
        return '[' + o.map(stable).join(',') + ']';
    return '{' + Object.keys(o).sort().map((k) => JSON.stringify(k) + ':' + stable(o[k])).join(',') + '}';
}
const uid = () => Math.random().toString(36).slice(2, 10);
exports.uid = uid;
const round2 = (n) => Math.round(n * 100) / 100;
exports.round2 = round2;
// Fallback exchange rates (units per 1 INR), used only if the live FX call fails.
exports.FALLBACK_FX = { INR: 1, USD: 0.0115, EUR: 0.0099, GBP: 0.0086, AED: 0.042, SGD: 0.0148, AUD: 0.0176, CAD: 0.016, JPY: 1.75, THB: 0.37 };
exports.CURRENCIES = Object.keys(exports.FALLBACK_FX);
/** True when a geocoding result is a whole country (not a city): a country has no single hotel market, so the app asks for a city. */
const isCountryPlace = (p) => !!p.isCountry || (!p.admin && !!p.country && p.name.trim().toLowerCase() === p.country.trim().toLowerCase());
exports.isCountryPlace = isCountryPlace;
