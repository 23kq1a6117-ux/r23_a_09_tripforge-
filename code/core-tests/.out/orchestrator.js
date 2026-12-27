"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateRequest = validateRequest;
exports.planTrip = planTrip;
// The orchestrator agent: validates the request, runs specialised agents in parallel, merges their findings via shared memory,
// resolves conflicts, fact-checks the result and assembles the final plan.
const budget_1 = require("./budget");
const agents_1 = require("./agents");
const conflicts_1 = require("./conflicts");
const context_1 = require("./context");
const itinerary_1 = require("./itinerary");
const verifier_1 = require("./verifier");
const util_1 = require("./util");
function validateRequest(r) {
    const e = [];
    if (!r.destination || !r.destination.name)
        e.push('Choose a destination from the suggestions.');
    else if ((0, util_1.isCountryPlace)(r.destination))
        e.push(`${r.destination.name} is a whole country. Pick a city instead (for example its capital or the city you want to stay in), so flights, hotels and places are in one place.`);
    if (r.startDate == null || isNaN((0, util_1.parseISO)(r.startDate)))
        e.push('Start date must be YYYY-MM-DD.');
    if (r.endDate == null || isNaN((0, util_1.parseISO)(r.endDate)))
        e.push('End date must be YYYY-MM-DD.');
    if (!e.length) {
        if ((0, util_1.parseISO)(r.startDate) < (0, util_1.parseISO)((0, util_1.todayISO)()))
            e.push('Start date cannot be in the past.');
        if ((0, util_1.parseISO)(r.endDate) < (0, util_1.parseISO)(r.startDate))
            e.push('End date must be on or after the start date.');
        else if ((0, util_1.daysBetween)(r.startDate, r.endDate) + 1 > 14)
            e.push('Trips are limited to 14 days.');
    }
    if (!r.travellers || r.travellers < 1 || r.travellers > 9)
        e.push('Travellers must be between 1 and 9.');
    if (!r.budget || !(r.budget > 0))
        e.push('Budget must be a positive number.');
    if (!r.currency || !util_1.CURRENCIES.includes(r.currency))
        e.push(`Currency must be one of ${util_1.CURRENCIES.join(', ')}.`);
    if ((r.interests || []).length > 8)
        e.push('Pick at most 8 interests.');
    return e;
}
const tipFor = (d) => {
    const w = d.weather;
    if (w?.rainy)
        return 'Rain is likely, so indoor stops are planned. Carry an umbrella.';
    if (w && w.tempMax != null && w.tempMax >= 33)
        return 'It will be hot. Start early, keep water handy and rest at midday.';
    if (d.activities.some((a) => ['beach', 'nature', 'adventure'].includes(a.category)))
        return 'Start early for the outdoor stops and keep some buffer time between places.';
    return 'Keep buffer time between stops and check opening hours before you go.';
};
async function planTrip(request, deps, onEvent, opts = {}) {
    const errs = validateRequest(request);
    if (errs.length)
        throw new Error(errs.join(' '));
    const t0 = Date.now();
    const ctx = { planId: (0, util_1.uid)(), request, settings: deps.settings, memory: new context_1.SharedMemory(), toolLog: [], gateway: deps.gateway, fxPerInr: 1, fresh: !!opts.fresh, emit: (0, context_1.makeEmit)(onEvent) };
    ctx.emit('plan_started', 'orchestrator', `Planning ${(0, util_1.daysBetween)(request.startDate, request.endDate) + 1} day(s) in ${request.destination.name}`);
    // live exchange rate (to scale INR-based cost estimates); falls back to a built-in table
    let fxNote = 'open.er-api.com';
    try {
        const r = await ctx.gateway.call(ctx, 'orchestrator', 'get_exchange_rates', {});
        ctx.fxPerInr = r.rates[request.currency] ?? util_1.FALLBACK_FX[request.currency];
    }
    catch {
        ctx.fxPerInr = util_1.FALLBACK_FX[request.currency];
        fxNote = 'built-in fallback table';
    }
    ctx.emit('tasks_split', 'orchestrator', 'Split the request into flight, hotel, weather and places tasks (running in parallel)');
    const results = await Promise.allSettled([(0, agents_1.flightAgent)(ctx), (0, agents_1.hotelAgent)(ctx), (0, agents_1.weatherAgent)(ctx), (0, agents_1.placesAgent)(ctx)]);
    const agentErrors = results.filter((r) => r.status === 'rejected').map((r) => String(r.reason?.message || r.reason));
    agentErrors.forEach((e) => ctx.emit('agent_error', 'orchestrator', e));
    await (0, itinerary_1.itineraryAgent)(ctx);
    ctx.emit('agent_started', 'budget_agent', 'Totalling costs');
    (0, budget_1.budgetAgent)(ctx);
    const { found, res } = await (0, conflicts_1.resolveConflicts)(ctx);
    ctx.emit('verifying', 'verifier', 'Checking that every fact in the plan came from a tool result');
    const m = ctx.memory, fl = m.read('flights'), hotels = m.read('hotels'), wx = m.read('weather'), pl = m.read('places');
    const days = m.read('itinerary').days;
    days.forEach((d) => (d.tip = tipFor(d)));
    const costs = m.read('budget');
    const base = {
        flights: fl && !fl.skipped ? { outbound: fl.outbound.selected, return: fl.return.selected } : null,
        hotel: hotels?.selected || null, days, costs,
    };
    const verification = (0, verifier_1.checkFacts)(base, ctx.toolLog);
    const notices = [];
    if (fl?.skipped)
        notices.push(fl.reason);
    if (hotels?.skipped)
        notices.push(hotels.reason);
    [...(fl?.errors || []), ...(hotels?.errors || []), ...(wx?.errors || []), ...(pl?.errors || [])].forEach((e) => notices.push(/All OpenStreetMap servers failed/.test(e) ? 'The free map servers are busy right now. Tap Refresh in a few minutes for restaurants and opening hours.' : `A data source failed: ${e}`));
    (pl?.missing || []).forEach((i) => notices.push(`No "${i}" places were found near ${request.destination.name}, so other sights were added.`));
    if (pl?.backup)
        notices.push('OpenStreetMap was busy or had few matches, so sights from Wikipedia were added (no restaurants or opening hours for those).');
    if (days.some((d) => d.activities.some((a) => a.generic && a.mapLink)))
        notices.push('Some days have no listed sights to visit, so a walk through the city centre was planned instead.');
    if (!(pl?.items || []).length)
        notices.push('No places could be loaded (the free map servers may be busy). Wait a minute and tap Refresh.');
    if (days.some((d) => d.weather?.kind === 'typical'))
        notices.push('For dates more than 16 days away the weather is typical weather from past years, not a forecast.');
    if (costs.missing.length)
        notices.push(`The total does not include: ${costs.missing.join(' and ')}.`);
    if (fl && !fl.skipped && costs.flights !== null)
        notices.push('Flight prices are per person (from Google Flights via SerpApi) multiplied by the number of travellers. Confirm on the airline site before booking.');
    if (hotels?.selected)
        notices.push('Hotel prices come from Google Hotels via SerpApi for the rooms needed (2 people per room). Confirm before booking.');
    notices.push(`Food, activity and transport costs are estimates, scaled with exchange rates from ${fxNote}. Place details come from OpenStreetMap, so check opening hours before you go.`);
    const stale = ctx.toolLog.filter((e) => ['search_flights', 'search_hotels'].includes(e.tool) && e.cacheHit && e.ageMs > 30 * 60000);
    if (stale.length)
        notices.push(`Some flight or hotel prices were fetched ${Math.round(Math.max(...stale.map((s) => s.ageMs)) / 60000)} minutes ago. Tap Refresh for live prices.`);
    if (!costs.withinBudget)
        notices.push(`The plan is ${Math.round(costs.shortfall)} ${costs.currency} over budget.`);
    agentErrors.forEach((e) => notices.push(e));
    const real = ctx.toolLog.filter((c) => !c.cacheHit && c.status === 'ok');
    const mapPoints = [];
    days.forEach((d) => { let n = 0; d.activities.forEach((a) => { if (!a.generic || a.mapLink)
        mapPoints.push({ day: d.dayNo, n: ++n, name: a.name, lat: a.lat, lon: a.lon, link: a.mapLink }); }); });
    const plan = {
        planId: ctx.planId, createdAt: Date.now(), request,
        summary: { destination: request.destination.name, origin: request.origin?.name, days: days.length, nights: Math.max(0, days.length - 1), travellers: request.travellers, currency: request.currency, budget: request.budget },
        ...base, conflicts: found.map((c) => ({ type: c.type, detail: c.detail })).filter((c, i, a) => a.findIndex((x) => x.detail === c.detail) === i), resolutions: res, verification,
        dataSources: { flights: fl?.skipped ? 'not used' : fl?.source || 'n/a', hotels: hotels?.skipped ? 'not used' : hotels?.source || 'n/a', weather: wx?.source || 'n/a', places: pl?.source || 'n/a', fx: fxNote },
        notices, toolCalls: { count: ctx.toolLog.length, cacheHits: ctx.toolLog.filter((c) => c.cacheHit).length, errors: ctx.toolLog.filter((c) => c.status === 'error').length, avgLatencyMs: real.length ? Math.round(real.reduce((s, c) => s + c.latencyMs, 0) / real.length) : 0 },
        latencyS: Math.round((Date.now() - t0) / 100) / 10, mapPoints,
    };
    ctx.emit('plan_ready', 'orchestrator', 'Your plan is ready', { total: costs.total });
    return plan;
}
