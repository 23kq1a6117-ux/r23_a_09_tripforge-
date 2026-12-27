"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.flightFits = void 0;
exports.detect = detect;
exports.resolveConflicts = resolveConflicts;
const budget_1 = require("./budget");
const agents_1 = require("./agents");
const itinerary_1 = require("./itinerary");
const flightrank_1 = require("./flightrank");
Object.defineProperty(exports, "flightFits", { enumerable: true, get: function () { return flightrank_1.flightFits; } });
const rainRisk = (ctx) => (ctx.memory.read('itinerary')?.days || []).flatMap((d) => d.activities.filter((a) => a.rainRisk).map((a) => ({ date: d.date, name: a.name })));
function detect(ctx) {
    const req = ctx.request, m = ctx.memory, out = [];
    const fl = m.read('flights');
    if (fl && !fl.skipped)
        for (const leg of ['outbound', 'return']) {
            const sel = fl[leg]?.selected;
            if (!sel)
                out.push({ type: 'no_flights', detail: `No ${leg} flight options were found.` });
            else if (!(0, flightrank_1.flightFits)(req, leg, sel))
                out.push({ type: 'date_clash', leg, detail: `The selected ${leg} flight (${sel.flightNumbers}, ${(leg === 'outbound' ? sel.arriveTime : sel.departTime).replace('T', ' ')}) does not fit your dates or leaves too little time at the destination.` });
        }
    const h = m.read('hotels');
    if (h && !h.skipped && !h.selected && !h.errors?.length)
        out.push({ type: 'no_hotels', detail: 'No hotel options were found.' });
    rainRisk(ctx).forEach((r) => out.push({ type: 'weather', detail: `Outdoor stop "${r.name}" is planned on a rainy day (${r.date}).` }));
    const b = m.read('budget');
    if (b && !b.withinBudget)
        out.push({ type: 'over_budget', detail: `Estimated total ${Math.round(b.total)} ${b.currency} is ${Math.round(b.shortfall)} over your budget of ${Math.round(b.budget)}.` });
    return out;
}
async function costAction(ctx) {
    const m = ctx.memory, req = ctx.request;
    const hotels = m.read('hotels');
    const sel = hotels?.selected;
    if (sel) {
        const cheaper = hotels.candidates.filter((h) => h.total < sel.total);
        if (cheaper.length) {
            const pool = cheaper.filter((h) => h.total <= 0.9 * sel.total);
            const list = pool.length ? pool : [cheaper.reduce((a, b) => (a.total > b.total ? a : b))];
            const nw = list.reduce((a, b) => ((b.rating ?? 0) > (a.rating ?? 0) || ((b.rating ?? 0) === (a.rating ?? 0) && b.total < a.total) ? b : a));
            hotels.selected = nw;
            m.write('conflict_resolver', 'hotels', hotels);
            (0, itinerary_1.rebuild)(ctx);
            return `Switched hotel from ${sel.name} to ${nw.name}`;
        }
    }
    const fl = m.read('flights');
    if (fl && !fl.skipped)
        for (const leg of ['return', 'outbound']) {
            const cur = fl[leg]?.selected;
            if (!cur)
                continue;
            const cheaper = fl[leg].candidates.filter((o) => o.pricePerPerson < cur.pricePerPerson && (0, flightrank_1.flightFits)(req, leg, o));
            if (cheaper.length) {
                const nw = cheaper.reduce((a, b) => (a.pricePerPerson < b.pricePerPerson ? a : b));
                fl[leg].selected = nw;
                m.write('conflict_resolver', 'flights', fl);
                (0, itinerary_1.rebuild)(ctx);
                return `Switched ${leg} flight from ${cur.flightNumbers} to ${nw.flightNumbers}`;
            }
        }
    const it = m.read('itinerary'), cur = it?.maxCostInr ?? Infinity;
    const next = cur === Infinity ? 300 : cur > 0 ? 0 : null;
    if (next !== null) {
        const days = (0, itinerary_1.rebuild)(ctx, { maxCostInr: next });
        if (days.some((d) => !d.activities.some((a) => a.category !== 'food'))) {
            (0, itinerary_1.rebuild)(ctx, { maxCostInr: cur });
            return null;
        } // would leave a day with nothing to do
        return next === 0 ? 'Limited the plan to free places only' : 'Limited paid places to about 300 INR per person or less';
    }
    return null;
}
async function resolveConflicts(ctx) {
    const req = ctx.request, m = ctx.memory, res = [];
    const found = detect(ctx);
    found.forEach((c) => ctx.emit('conflict_detected', 'conflict_resolver', c.detail, { type: c.type }));
    // 1) flight timing
    let changed = false;
    for (const c of found.filter((x) => x.type === 'date_clash')) {
        const fl = m.read('flights'), leg = c.leg;
        const ok = fl[leg].candidates.filter((o) => (0, flightrank_1.flightFits)(req, leg, o));
        if (ok.length) {
            const old = fl[leg].selected, nw = (0, flightrank_1.bestFlight)(req, leg, ok, ctx.fxPerInr) || ok[0];
            fl[leg].selected = nw;
            m.write('conflict_resolver', 'flights', fl);
            changed = true;
            res.push({ conflict: 'date_clash', action: `Switched ${leg} flight from ${old.flightNumbers} to ${nw.flightNumbers} (fits your dates)`, resolved: true });
            ctx.emit('conflict_resolved', 'conflict_resolver', `Switched ${leg} flight to ${nw.flightNumbers}`);
        }
        else
            res.push({ conflict: 'date_clash', action: `No ${leg} flight fits your dates. Try other dates.`, resolved: false });
    }
    if (changed) {
        (0, itinerary_1.rebuild)(ctx);
        (0, budget_1.budgetAgent)(ctx);
    }
    // 2) weather: search more indoor places, then re-plan
    const searched = m.read('places')?.searched || [];
    if (rainRisk(ctx).length && !(searched.includes('museums') && searched.includes('shopping'))) {
        const { items } = await (0, agents_1.fetchPlaces)(ctx, 'conflict_resolver', ['museums', 'shopping']);
        const pl = m.read('places');
        const have = new Set(pl.items.map((p) => p.id));
        pl.items = [...pl.items, ...items.filter((p) => !have.has(p.id))];
        pl.searched = [...searched, 'museums', 'shopping'];
        m.write('conflict_resolver', 'places', pl);
        (0, itinerary_1.rebuild)(ctx);
        (0, budget_1.budgetAgent)(ctx);
        const left = rainRisk(ctx);
        res.push({ conflict: 'weather', action: 'Searched for indoor places (museums, shopping) and re-planned the rainy days', resolved: !left.length });
        if (left.length)
            res.push({ conflict: 'weather', action: 'Some outdoor stops remain on rainy days. Carry rain gear.', resolved: false });
    }
    // 3) budget
    let b = m.read('budget');
    for (let i = 0; i < 12 && !b.withinBudget; i++) {
        const action = await costAction(ctx);
        if (!action)
            break;
        const nb = (0, budget_1.budgetAgent)(ctx);
        res.push({ conflict: 'over_budget', action, totalBefore: b.total, totalAfter: nb.total, resolved: nb.withinBudget });
        ctx.emit('conflict_resolved', 'conflict_resolver', action, { totalAfter: nb.total });
        b = nb;
    }
    if (!b.withinBudget)
        res.push({ conflict: 'over_budget', action: `Still ${Math.round(b.shortfall)} ${b.currency} over budget after all cost-saving steps. Consider fewer days, a lower hotel budget or a higher budget.`, resolved: false });
    return { found, res };
}
