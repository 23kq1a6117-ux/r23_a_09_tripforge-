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
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyFeedback = exports.ToolGateway = exports.Http = exports.MemoryCache = exports.checkSerpApiKey = exports.KNOWN_INTERESTS = exports.TOOLS = exports.isIata = exports.AIRPORTS = exports.nearestAirports = exports.validateRequest = exports.planTrip = void 0;
exports.createEngine = createEngine;
exports.quickTool = quickTool;
exports.selfTest = selfTest;
const cache_1 = require("./cache");
const gateway_1 = require("./gateway");
const net_1 = require("./net");
const tools_1 = require("./tools");
const util_1 = require("./util");
const tools_2 = require("./tools");
__exportStar(require("./types"), exports);
__exportStar(require("./util"), exports);
var orchestrator_1 = require("./orchestrator");
Object.defineProperty(exports, "planTrip", { enumerable: true, get: function () { return orchestrator_1.planTrip; } });
Object.defineProperty(exports, "validateRequest", { enumerable: true, get: function () { return orchestrator_1.validateRequest; } });
var airports_1 = require("./airports");
Object.defineProperty(exports, "nearestAirports", { enumerable: true, get: function () { return airports_1.nearestAirports; } });
Object.defineProperty(exports, "AIRPORTS", { enumerable: true, get: function () { return airports_1.AIRPORTS; } });
Object.defineProperty(exports, "isIata", { enumerable: true, get: function () { return airports_1.isIata; } });
var tools_3 = require("./tools");
Object.defineProperty(exports, "TOOLS", { enumerable: true, get: function () { return tools_3.TOOLS; } });
Object.defineProperty(exports, "KNOWN_INTERESTS", { enumerable: true, get: function () { return tools_3.KNOWN_INTERESTS; } });
Object.defineProperty(exports, "checkSerpApiKey", { enumerable: true, get: function () { return tools_3.checkSerpApiKey; } });
var cache_2 = require("./cache");
Object.defineProperty(exports, "MemoryCache", { enumerable: true, get: function () { return cache_2.MemoryCache; } });
var net_2 = require("./net");
Object.defineProperty(exports, "Http", { enumerable: true, get: function () { return net_2.Http; } });
var gateway_2 = require("./gateway");
Object.defineProperty(exports, "ToolGateway", { enumerable: true, get: function () { return gateway_2.ToolGateway; } });
var feedback_1 = require("./feedback");
Object.defineProperty(exports, "applyFeedback", { enumerable: true, get: function () { return feedback_1.applyFeedback; } });
/** Builds the engine. In the app: pass an AsyncStorage-backed cache. In tests: pass a fake fetch. */
function createEngine(opts) {
    const http = new net_1.Http(opts.fetchFn);
    if (opts.timeScale !== undefined)
        http.timeScale = opts.timeScale;
    const settings = opts.settings;
    const gateway = new gateway_1.ToolGateway(tools_1.TOOLS, { http, settings }, opts.cache || new cache_1.MemoryCache());
    return { http, gateway, settings, cache: opts.cache || gateway.cache };
}
/** Runs one tool outside a plan (used for place search-as-you-type), with caching. */
async function quickTool(engine, name, args) {
    const tool = (0, tools_2.toolByName)(name);
    if (!tool)
        throw new Error('Unknown tool ' + name);
    const key = `${name}:${(0, util_1.stable)(args)}`, hit = await engine.cache.get(key);
    if (hit)
        return hit.value;
    const v = await tool.handler(args, { http: engine.http, settings: engine.settings });
    await engine.cache.set(key, v, tool.ttlMs);
    return v;
}
const hintFor = (msg) => {
    const m = msg.replace(/https?:\/\/\S+/g, ''); // ignore URLs: they contain words like "limit"
    if (/Invalid API key|invalid.*key/i.test(m) || (/serpapi/i.test(m) && /HTTP 40[13]\b/.test(m)))
        return 'The SerpApi key looks wrong. Copy it again from serpapi.com/manage-api-key.';
    if (/run out of searches|out of searches|quota|plan limit|searches? (are|is) used up/i.test(m))
        return 'Your free monthly SerpApi searches are used up. They reset next month.';
    if (/HTTP 404/.test(m))
        return 'The service did not know that address. Update the app, or tell the developer the first line of this message.';
    if (/429|busy|50[234]/.test(m))
        return 'The free service is busy. Wait a minute and try again (the app retries automatically).';
    if (/Network request failed|failed|abort/i.test(m))
        return 'No internet, a firewall, or the service is down. Check your connection and try again.';
    return 'See the message above.';
};
/** Diagnostics for the Settings screen: tells the user exactly which data source works and which does not. */
async function selfTest(engine, opts = {}) {
    const env = { http: engine.http, settings: engine.settings }, out = [];
    const step = async (name, fn) => {
        const t0 = Date.now();
        try {
            out.push({ name, ok: true, detail: await fn(), ms: Date.now() - t0 });
        }
        catch (e) {
            const m = String(e?.message || e);
            out.push({ name, ok: false, detail: m.slice(0, 200), ms: Date.now() - t0, hint: hintFor(m) });
        }
    };
    const goa = { lat: 15.49, lon: 73.83 };
    await step('Place search (Open-Meteo geocoding)', async () => { const r = await (0, tools_2.toolByName)('geocode_place').handler({ query: 'Goa' }, env); if (!r.results.length)
        throw new Error('no results'); return `${r.results.length} results, first: ${r.results[0].name}`; });
    await step('Weather (Open-Meteo)', async () => { const r = await (0, tools_2.toolByName)('get_weather_forecast').handler({ lat: goa.lat, lon: goa.lon, start_date: (0, util_1.addDays)((0, util_1.todayISO)(), 1), end_date: (0, util_1.addDays)((0, util_1.todayISO)(), 2) }, env); if (!r.days.length)
        throw new Error('no days returned'); return `${r.days[0].summary}, rain chance ${r.days[0].precipProb ?? '?'}%`; });
    await step('Places (OpenStreetMap Overpass)', async () => { const r = await (0, tools_2.toolByName)('search_places').handler({ ...goa, interests: ['beaches'], limit: 3 }, env); if (!r.places.length)
        throw new Error('no places returned'); return `${r.places.length}+ places via ${r.mirror.replace(/^https?:\/\//, '').split('/')[0]}, e.g. ${r.places[0].name}`; });
    await step('Landmarks backup (Wikipedia)', async () => { const r = await (0, tools_2.toolByName)('search_landmarks').handler({ ...goa, limit: 5 }, env); if (!r.places.length)
        throw new Error('no landmarks returned'); return `${r.places.length} landmarks, e.g. ${r.places[0].name}`; });
    await step('Exchange rates', async () => { const r = await (0, tools_2.toolByName)('get_exchange_rates').handler({}, env); return `1 INR = ${r.rates.USD} USD`; });
    if (engine.settings.serpApiKey) {
        await step('SerpApi key', async () => { const k = await (0, tools_2.checkSerpApiKey)(engine.http, engine.settings.serpApiKey); return `${k.plan || 'plan'}: ${k.left} searches left this month`; });
        if (opts.paid) {
            const d1 = (0, util_1.addDays)((0, util_1.todayISO)(), 30), d2 = (0, util_1.addDays)((0, util_1.todayISO)(), 31);
            await step('Flights (uses 1 search)', async () => { const r = await (0, tools_2.toolByName)('search_flights').handler({ origin: 'HYD', destination: 'GOI', date: d1, currency: 'INR' }, env); if (!r.offers.length)
                throw new Error('0 offers returned'); return `${r.offers.length} offers, cheapest ${r.offers[0].pricePerPerson} INR (${r.offers[0].airline})`; });
            await step('Hotels (uses 1 search)', async () => { const r = await (0, tools_2.toolByName)('search_hotels').handler({ query: 'Goa', check_in: d1, check_out: d2, adults: 2, nights: 1, currency: 'INR' }, env); if (!r.hotels.length)
                throw new Error('0 hotels returned'); return `${r.hotels.length} hotels, cheapest ${r.hotels[0].total} INR (${r.hotels[0].name})`; });
        }
    }
    else
        out.push({ name: 'SerpApi key', ok: false, detail: 'No key saved', ms: 0, hint: 'Optional. Add a free key to get real flight and hotel prices.' });
    return out;
}
