"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildItinerary = buildItinerary;
exports.rebuild = rebuild;
exports.itineraryAgent = itineraryAgent;
const util_1 = require("./util");
const DAY_START = 9 * 60, DAY_END = 19 * 60 + 30, LUNCH_FROM = 12 * 60, MAX_ACTS = 4, SPEED = 25;
function buildItinerary(req, places, weather, hotel, outF, retF, excluded, maxCostInr, fxPerInr) {
    const pool = places.filter((p) => !excluded.includes(p.id) && (p.category === 'food' || p.costInr <= maxCostInr));
    const food = pool.filter((p) => p.category === 'food'), other = pool.filter((p) => p.category !== 'food');
    const home = hotel?.lat != null && hotel?.lon != null ? [hotel.lat, hotel.lon] : [req.destination.lat, req.destination.lon];
    const used = new Set(), days = [];
    const dates = (0, util_1.dateRange)(req.startDate, req.endDate);
    const perDay = Math.max(1, Math.min(MAX_ACTS, Math.ceil(other.length / dates.length))); // few places: spread them over the days instead of filling day 1
    dates.forEach((iso, idx) => {
        const w = weather[iso] || null;
        const rainy = !!w?.rainy || !!req.avoidOutdoor;
        const rainyLeft = dates.slice(idx + 1).filter((d) => !!weather[d]?.rainy || !!req.avoidOutdoor).length; // keep indoor places for the rainy days still to come
        let t = DAY_START, limit = DAY_END, pos = home, lunchDone = false, exploreDone = false, n = 0, kmTotal = 0;
        if (idx === 0 && outF && outF.arriveTime.slice(0, 10) === iso)
            t = Math.max(t, (0, util_1.minutesOf)(outF.arriveTime) + 120);
        if (idx === dates.length - 1 && retF && retF.departTime.slice(0, 10) === iso)
            limit = Math.min(limit, (0, util_1.minutesOf)(retF.departTime) - 180);
        const acts = [];
        const leg = (p) => { const km = (0, util_1.haversineKm)(pos[0], pos[1], p.lat, p.lon) * 1.3; return { km, mins: (km / SPEED) * 60 + 10 }; };
        const pick = (cands) => {
            let best = null;
            for (const p of cands) {
                const { km, mins } = leg(p);
                const s = t + mins, e = s + p.durationMin;
                if (e > limit)
                    continue;
                const score = p.score - 0.15 * km + (req.interests.includes(p.interest) ? 0.4 : 0) - (!rainy && rainyLeft > 0 && p.indoor ? 1.5 : 0);
                if (!best || score > best.score)
                    best = { score, p, km, s, e };
            }
            return best;
        };
        const mk = (p, s, e, km, risk) => ({ placeId: p.id, name: p.name, category: p.category, interest: p.interest, lat: p.lat, lon: p.lon, start: (0, util_1.hhmm)(s), end: (0, util_1.hhmm)(e), mapLink: p.mapLink,
            indoor: p.indoor, estCost: p.category === 'food' ? 0 : Math.round(p.costInr * req.travellers * fxPerInr * 100) / 100, rainRisk: risk && !p.indoor, generic: false, travelKm: Math.round(km * 100) / 100, openingHours: p.openingHours });
        for (;;) {
            if (!lunchDone && t >= LUNCH_FROM - 30 && t + 60 <= limit) {
                lunchDone = true;
                const b = pick(food.filter((p) => !used.has(p.id)));
                if (b) {
                    const s = Math.max(b.s, LUNCH_FROM);
                    used.add(b.p.id);
                    acts.push(mk(b.p, s, s + 60, b.km, false));
                    t = s + 60;
                    pos = [b.p.lat, b.p.lon];
                    kmTotal += b.km;
                }
                else {
                    const s = Math.max(t, LUNCH_FROM);
                    acts.push({ placeId: null, name: 'Lunch at a local restaurant', category: 'food', interest: 'food', lat: pos[0], lon: pos[1], start: (0, util_1.hhmm)(s), end: (0, util_1.hhmm)(s + 60), mapLink: '', indoor: true, estCost: 0, rainRisk: false, generic: true, travelKm: 0 });
                    t = s + 60;
                }
                continue;
            }
            if (n >= perDay) {
                if (!lunchDone && t < LUNCH_FROM - 30 && LUNCH_FROM + 60 <= limit) {
                    t = LUNCH_FROM - 30;
                    continue;
                }
                break;
            }
            const avail = other.filter((p) => !used.has(p.id));
            let b = null, risk = false;
            if (rainy) {
                b = pick(avail.filter((p) => p.indoor));
                if (!b && n === 0) {
                    b = pick(avail);
                    risk = true;
                }
            }
            else
                b = pick(avail); // on a rainy day go outdoors only if nothing indoor exists at all
            if (!b) {
                // Nothing left to visit. Never leave the day empty: a walk through the centre fills the morning, and lunch is still scheduled.
                const [cx, cy] = [req.destination.lat, req.destination.lon];
                if (n === 0 && !exploreDone && limit - t >= 120) {
                    exploreDone = true;
                    const e = Math.min(t + 150, Math.max(t + 120, LUNCH_FROM)), km = (0, util_1.haversineKm)(pos[0], pos[1], cx, cy) * 1.3;
                    acts.push({ placeId: null, name: `Explore central ${req.destination.name} on foot`, category: 'attraction', interest: 'attractions', lat: cx, lon: cy, start: (0, util_1.hhmm)(t), end: (0, util_1.hhmm)(e), mapLink: (0, util_1.mapLink)(cx, cy), indoor: false, estCost: 0, rainRisk: false, generic: true, travelKm: Math.round(km * 100) / 100 });
                    t = e;
                    pos = [cx, cy];
                    kmTotal += km;
                    n++;
                    continue;
                }
                if (!lunchDone && t < LUNCH_FROM - 30 && LUNCH_FROM + 60 <= limit) {
                    t = LUNCH_FROM - 30;
                    continue;
                } // jump ahead to lunch time
                break;
            }
            used.add(b.p.id);
            acts.push(mk(b.p, b.s, b.e, b.km, risk));
            t = b.e;
            pos = [b.p.lat, b.p.lon];
            kmTotal += b.km;
            n++;
        }
        days.push({ dayNo: idx + 1, date: iso, weather: w, activities: acts, distanceKm: Math.round(kmTotal * 100) / 100, tip: '' });
    });
    return days;
}
function rebuild(ctx, opts = {}) {
    const m = ctx.memory, prev = m.read('itinerary') || {};
    const excluded = opts.excluded ?? prev.excluded ?? [], maxCostInr = opts.maxCostInr ?? prev.maxCostInr ?? Infinity;
    const places = (m.read('places')?.items || []);
    const weather = m.read('weather')?.days || {};
    const hotel = (m.read('hotels')?.selected || null);
    const fl = m.read('flights') || {};
    const days = buildItinerary(ctx.request, places, weather, hotel, fl.outbound?.selected || null, fl.return?.selected || null, excluded, maxCostInr, ctx.fxPerInr);
    m.write('itinerary_agent', 'itinerary', { days, excluded, maxCostInr });
    return days;
}
async function itineraryAgent(ctx) {
    ctx.emit('agent_started', 'itinerary_agent', 'Planning each day');
    const days = rebuild(ctx, { excluded: [], maxCostInr: Infinity });
    ctx.emit('agent_finished', 'itinerary_agent', `${days.length} day(s) planned`);
}
