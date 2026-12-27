"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseSimple = parseSimple;
exports.parseWithLlm = parseWithLlm;
exports.bookingLink = bookingLink;
// Turns "bus from Guntur to Hyderabad tomorrow" into a search, and builds booking hand-off links.
const llm_1 = require("./llm");
const util_1 = require("./util");
/** Offline parser, used when there is no AI key. */
function parseSimple(text, today = (0, util_1.todayISO)()) {
    const t = text.trim();
    const mode = /\bbus/i.test(t) ? 'bus' : /\btrain|\brail/i.test(t) ? 'train' : 'flight';
    const date = /\d{4}-\d{2}-\d{2}/.exec(t)?.[0] ?? (/day after tomorrow/i.test(t) ? (0, util_1.addDays)(today, 2) : /\btoday\b/i.test(t) ? today : (0, util_1.addDays)(today, 1));
    const m = /(?:from\s+)?([a-z ]+?)\s+to\s+([a-z ]+?)(?=\s+(?:on|today|tomorrow|day|by)\b|\s+\d|[,.]|$)/i.exec(t.replace(/^.*?\b(?:bus|train|flights?)\b\s*/i, ''));
    return { mode, date, from: m?.[1].trim() ?? '', to: m?.[2].trim() ?? '' };
}
/** The AI only reads the request. It never supplies fares, seats or timings. */
async function parseWithLlm(text, key, http, today = (0, util_1.todayISO)()) {
    const out = await (0, llm_1.askLlm)(http, key, `Today is ${today}. Extract the travel request. Reply with JSON only: {"mode":"flight"|"train"|"bus","from":city,"to":city,"date":"YYYY-MM-DD","fromIata":code,"toIata":code}. IATA = nearest commercial airport. Use "" if unknown.`, [{ role: 'user', content: text }], true);
    const q = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
    if (!['flight', 'train', 'bus'].includes(q.mode))
        throw new Error('AI reply not understood');
    return q;
}
const slug = (s) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
function bookingLink(q) {
    if (q.mode === 'bus')
        return { label: 'Book on redBus', url: `https://www.redbus.in/bus-tickets/${slug(q.from)}-to-${slug(q.to)}` };
    if (q.mode === 'train')
        return { label: 'Book on IRCTC', url: 'https://www.irctc.co.in/nget/train-search' };
    return { label: 'Book on Google Flights', url: `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights from ${q.fromIata || q.from} to ${q.toIata || q.to} on ${q.date} one way`)}` };
}
