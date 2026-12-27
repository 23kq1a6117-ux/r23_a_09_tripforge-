"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dirLink = exports.toolByName = exports.TOOLS = exports.KNOWN_INTERESTS = void 0;
exports.checkSerpApiKey = checkSerpApiKey;
const util_1 = require("./util");
Object.defineProperty(exports, "dirLink", { enumerable: true, get: function () { return util_1.dirLink; } });
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
// ------------------------------------------------------------------ geocoding (Open-Meteo, free, no key)
const geocode = {
    name: 'geocode_place', ttlMs: 30 * DAY,
    description: 'Find places (cities, regions) by name. Returns coordinates, country and region.',
    inputSchema: { type: 'object', properties: { query: { type: 'string' }, count: { type: 'integer' } }, required: ['query'] },
    async handler({ query, count = 6 }, env) {
        const j = await env.http.json(`https://geocoding-api.open-meteo.com/v1/search?${(0, util_1.qs)({ name: query, count, language: 'en', format: 'json' })}`);
        const results = (j.results || []).map((r) => ({ name: r.name, lat: r.latitude, lon: r.longitude, country: r.country, countryCode: r.country_code, admin: r.admin1, isCountry: /^PCL/.test(String(r.feature_code || '')) || undefined }));
        return { source: 'open-meteo-geocoding', results };
    },
};
// ------------------------------------------------------------------ weather (Open-Meteo, free, no key)
const WMO = { 0: 'Clear sky', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle',
    61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Rain showers', 81: 'Rain showers', 82: 'Violent showers', 85: 'Snow showers', 86: 'Snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Thunderstorm' };
const RAIN = (c) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;
const shiftYear = (iso, by) => `${+iso.slice(0, 4) + by}${iso.slice(4)}`;
const DAILY = 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max';
const weather = {
    name: 'get_weather_forecast', ttlMs: 3 * HOUR,
    description: 'Daily weather for a location and date range. Dates within 16 days use the live forecast; later dates use typical weather from the last 3 years (clearly labelled).',
    inputSchema: { type: 'object', properties: { lat: { type: 'number' }, lon: { type: 'number' }, start_date: { type: 'string' }, end_date: { type: 'string' } }, required: ['lat', 'lon', 'start_date', 'end_date'] },
    async handler({ lat, lon, start_date, end_date }, env) {
        const horizon = (0, util_1.addDays)((0, util_1.todayISO)(), 15);
        const dates = (0, util_1.dateRange)(start_date, end_date);
        const fc = dates.filter((d) => (0, util_1.parseISO)(d) <= (0, util_1.parseISO)(horizon) && (0, util_1.parseISO)(d) >= (0, util_1.parseISO)((0, util_1.todayISO)()));
        const far = dates.filter((d) => (0, util_1.parseISO)(d) > (0, util_1.parseISO)(horizon));
        const out = [];
        if (fc.length) {
            const j = await env.http.json(`https://api.open-meteo.com/v1/forecast?${(0, util_1.qs)({ latitude: lat, longitude: lon, daily: DAILY, timezone: 'auto', start_date: fc[0], end_date: fc[fc.length - 1] })}`);
            const d = j.daily;
            d.time.forEach((day, i) => {
                const code = d.weather_code[i], prob = d.precipitation_probability_max ? d.precipitation_probability_max[i] : null;
                out.push({ date: day, summary: WMO[code] || 'Mixed', tempMax: d.temperature_2m_max[i], tempMin: d.temperature_2m_min[i], precipProb: prob, rainy: RAIN(code) || (prob ?? 0) >= 60, kind: 'forecast' });
            });
        }
        if (far.length) {
            const years = await Promise.all([1, 2, 3].map(async (n) => {
                try {
                    const j = await env.http.json(`https://archive-api.open-meteo.com/v1/archive?${(0, util_1.qs)({ latitude: lat, longitude: lon, daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum', timezone: 'auto', start_date: shiftYear(far[0], -n), end_date: shiftYear(far[far.length - 1], -n) })}`);
                    return j.daily;
                }
                catch {
                    return null;
                }
            }));
            const ok = years.filter(Boolean);
            far.forEach((day, i) => {
                const rows = ok.map((y) => ({ max: y.temperature_2m_max?.[i], min: y.temperature_2m_min?.[i], rain: y.precipitation_sum?.[i] })).filter((r) => r.max != null);
                if (!rows.length) {
                    out.push({ date: day, summary: 'No weather data available', tempMax: null, tempMin: null, precipProb: null, rainy: false, kind: 'none' });
                    return;
                }
                const prob = Math.round((100 * rows.filter((r) => (r.rain ?? 0) >= 2.5).length) / rows.length);
                const avg = (k) => Math.round((rows.reduce((s, r) => s + r[k], 0) / rows.length) * 10) / 10;
                out.push({ date: day, summary: prob >= 60 ? 'Typically rainy (past years)' : prob >= 30 ? 'Some rain likely (past years)' : 'Typically dry (past years)', tempMax: avg('max'), tempMin: avg('min'), precipProb: prob, rainy: prob >= 60, kind: 'typical' });
            });
        }
        const past = dates.filter((d) => (0, util_1.parseISO)(d) < (0, util_1.parseISO)((0, util_1.todayISO)()));
        past.forEach((d) => out.push({ date: d, summary: 'Date is in the past', tempMax: null, tempMin: null, precipProb: null, rainy: false, kind: 'none' }));
        out.sort((a, b) => (a.date < b.date ? -1 : 1));
        return { source: 'open-meteo', days: out };
    },
};
const SPEC = {
    beaches: [[{ k: 'natural', eq: 'beach' }]],
    food: [[{ k: 'amenity', re: 'restaurant|cafe|food_court' }]],
    history: [[{ k: 'historic', re: 'castle|fort|monument|ruins|archaeological_site|memorial|palace|manor|city_gate' }]],
    museums: [[{ k: 'tourism', re: 'museum|gallery' }]],
    nature: [[{ k: 'leisure', re: 'park|garden|nature_reserve' }], [{ k: 'natural', re: 'peak|waterfall|cave_entrance|hot_spring' }], [{ k: 'tourism', eq: 'viewpoint' }]],
    shopping: [[{ k: 'shop', eq: 'mall' }], [{ k: 'amenity', eq: 'marketplace' }]],
    temples: [[{ k: 'amenity', eq: 'place_of_worship' }, { k: 'religion', re: 'hindu|buddhist|jain|sikh' }]],
    nightlife: [[{ k: 'amenity', re: 'bar|pub|nightclub' }]],
    adventure: [[{ k: 'leisure', re: 'water_park|miniature_golf' }], [{ k: 'tourism', eq: 'theme_park' }], [{ k: 'sport', re: 'surfing|scuba_diving|climbing|kayak' }]],
    culture: [[{ k: 'historic' }], [{ k: 'tourism', re: 'museum|gallery' }]],
    attractions: [[{ k: 'tourism', eq: 'attraction' }]],
};
const ALIAS = { beach: 'beaches', museum: 'museums', art: 'museums', temple: 'temples' };
const canon = (i) => { const k = ALIAS[i] || i; return SPEC[k] ? k : 'attractions'; };
const META = {
    beaches: { category: 'beach', indoor: false, minutes: 120, costInr: 0 }, food: { category: 'food', indoor: true, minutes: 60, costInr: 0 },
    history: { category: 'history', indoor: false, minutes: 90, costInr: 250 }, museums: { category: 'museum', indoor: true, minutes: 90, costInr: 300 },
    nature: { category: 'nature', indoor: false, minutes: 120, costInr: 0 }, shopping: { category: 'shopping', indoor: true, minutes: 90, costInr: 0 },
    temples: { category: 'temple', indoor: false, minutes: 60, costInr: 0 }, nightlife: { category: 'nightlife', indoor: true, minutes: 120, costInr: 600 },
    adventure: { category: 'adventure', indoor: false, minutes: 150, costInr: 1200 }, culture: { category: 'history', indoor: false, minutes: 90, costInr: 250 },
    attractions: { category: 'attraction', indoor: false, minutes: 90, costInr: 150 },
};
exports.KNOWN_INTERESTS = ['beaches', 'food', 'history', 'museums', 'nature', 'shopping', 'temples', 'nightlife', 'adventure'];
const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.openstreetmap.fr/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const DENSE = new Set(['food', 'nightlife', 'shopping']); // thousands of results in big cities: search a smaller radius
const cond = (c) => (c.eq !== undefined ? `["${c.k}"="${c.eq}"]` : c.re ? `["${c.k}"~"^(${c.re})$"]` : `["${c.k}"]`);
const matches = (t, group) => group.every((c) => (c.eq !== undefined ? t[c.k] === c.eq : c.re ? new RegExp(`^(${c.re})$`).test(t[c.k] || '') : t[c.k] != null));
/** One request at a time to the shared Overpass servers (parallel calls get rejected as "too many requests"). */
function serial(http, fn) {
    const prev = http.__overpassQ || Promise.resolve();
    const run = prev.then(fn, fn);
    http.__overpassQ = run.then(() => undefined, () => undefined);
    return run;
}
/** Tries each Overpass server in turn and reports what every one of them said if all fail. */
async function overpass(env, query) {
    const http = env.http, errors = [];
    const order = http.__goodMirror ? [http.__goodMirror, ...MIRRORS.filter((m) => m !== http.__goodMirror)] : MIRRORS;
    for (const mirror of order) {
        try {
            const j = await serial(http, () => env.http.json(mirror, { method: 'POST', body: 'data=' + encodeURIComponent(query), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, minIntervalMs: 1200, retries: 0, timeoutMs: 24000 }));
            // Overpass answers HTTP 200 with an empty list plus a "remark" when it is overloaded or the query timed out: treat that as a failure
            if (!(j.elements || []).length && j.remark && /error|timed out|time out|too busy|out of memory|rate/i.test(j.remark))
                throw new Error('busy: ' + String(j.remark).slice(0, 100));
            http.__goodMirror = mirror;
            return { elements: j.elements || [], mirror };
        }
        catch (e) {
            errors.push(`${mirror.replace(/^https?:\/\//, '').split('/')[0]}: ${String(e?.message || e).replace(/^Invalid JSON from [^ ]+ /, 'bad answer ').slice(0, 110)}`);
        }
    }
    throw new Error('All OpenStreetMap servers failed. ' + errors.join(' | '));
}
const places = {
    name: 'search_places', ttlMs: 7 * DAY,
    description: 'Find real places (from OpenStreetMap) near a coordinate for one or more interests (beaches, food, history, museums, nature, shopping, temples, nightlife, adventure, attractions). One request covers all interests.',
    inputSchema: { type: 'object', properties: { lat: { type: 'number' }, lon: { type: 'number' }, interests: { type: 'array', items: { type: 'string' } }, radius_m: { type: 'integer' }, limit: { type: 'integer' } }, required: ['lat', 'lon', 'interests'] },
    async handler({ lat, lon, interests, interest, radius_m, limit = 25 }, env) {
        const wanted = [...new Set((interests && interests.length ? interests : [interest || 'attractions']).map((i) => canon(String(i).toLowerCase())))];
        const radius = (k, mult) => Math.round((radius_m || (DENSE.has(k) ? 5000 : 12000)) * mult);
        const build = (keys, mult) => `[out:json][timeout:20];` + keys.map((k, i) => {
            const alts = SPEC[k].map((g) => `nwr${g.map(cond).join('')}["name"](around:${radius(k, mult)},${lat},${lon});`).join('');
            return `(${alts})->.k${i};.k${i} out center tags ${DENSE.has(k) ? 60 : 80};`;
        }).join('');
        const found = new Map(), by = {};
        let mirror = '', widened = false;
        const ingest = (elements, keys) => {
            for (const el of elements) {
                const t = el.tags || {}, name = t['name:en'] || t.name, plat = el.lat ?? el.center?.lat, plon = el.lon ?? el.center?.lon;
                const id = `${el.type}/${el.id}`;
                if (!name || plat == null || plon == null || found.has(id))
                    continue;
                const key = keys.find((k) => SPEC[k].some((g) => matches(t, g)));
                if (!key)
                    continue;
                const meta = META[key], fee = t.fee === 'no' ? 'free' : t.fee === 'yes' ? 'paid' : 'unknown';
                let cost = meta.costInr;
                if (fee === 'free')
                    cost = 0;
                else if (fee === 'paid' && cost === 0 && meta.category !== 'food')
                    cost = 100;
                const indoorTag = ['museum', 'gallery'].includes(t.tourism) || ['restaurant', 'cafe', 'bar', 'pub', 'nightclub'].includes(t.amenity) || t.shop === 'mall';
                const score = Math.min(5, 3 + (t.wikidata ? 1.2 : 0) + (t.wikipedia ? 0.8 : 0) + (t.website || t['contact:website'] ? 0.3 : 0) + (t.opening_hours ? 0.2 : 0) + (t['name:en'] ? 0.1 : 0));
                const place = { id, name, lat: plat, lon: plon, category: meta.category, interest: key, indoor: indoorTag || meta.indoor, durationMin: meta.minutes, score, fee, costInr: cost,
                    openingHours: t.opening_hours, website: t.website || t['contact:website'], mapLink: (0, util_1.mapLink)(plat, plon), osmUrl: `https://www.openstreetmap.org/${el.type}/${el.id}` };
                found.set(id, place);
                (by[key] = by[key] || []).push(place);
            }
        };
        const r1 = await overpass(env, build(wanted, 1));
        mirror = r1.mirror;
        ingest(r1.elements, wanted);
        const sparse = wanted.filter((k) => (by[k] || []).length < 3).slice(0, 3); // widen the area once for interests with few results (for example a beach 20 km away)
        if (sparse.length) {
            try {
                const r2 = await overpass(env, build(sparse, 2.5));
                widened = true;
                ingest(r2.elements, sparse);
            }
            catch { /* the first answer is still useful */ }
        }
        const out = [];
        for (const k of wanted)
            out.push(...(by[k] || []).sort((a, b) => b.score - a.score || (0, util_1.haversineKm)(lat, lon, a.lat, a.lon) - (0, util_1.haversineKm)(lat, lon, b.lat, b.lon)).slice(0, limit));
        return { source: 'openstreetmap-overpass', mirror, widened, counts: Object.fromEntries(wanted.map((k) => [k, (by[k] || []).length])), places: out };
    },
};
// ------------------------------------------------------------------ landmarks (Wikipedia GeoSearch, free, no key): backup when OpenStreetMap is busy
const LM_POS = /(fort|palace|temple|mandir|museum|beach|park|garden|lake|church|cathedral|mosque|masjid|tower|bridge|market|bazaar|gallery|castle|monument|memorial|square|zoo|falls|waterfall|cave|island|viewpoint|dam|gate|abbey|basilica|tomb|mausoleum|stupa|monastery|ghat|observatory|aquarium|theatre|theater|stadium|library|hall|eye|shard|wheel|abbey|bay|cliff|fountain|plaza|promenade|pier|harbour|harbor|reserve|sanctuary)/i;
const LM_NEG = /(railway|station|school|college|university|hospital|road|street|highway|airport|metro|junction|constituency|district|village|ward|neighbourhood|neighborhood|locality|institute|bank|hotel|apartments|estate|football club|council|borough)/i;
const lmCategory = (t) => /beach|bay|cliff|pier/i.test(t) ? 'beaches' : /museum|gallery|aquarium|library|theatre|theater|observatory/i.test(t) ? 'museums' : /temple|mandir|church|cathedral|mosque|masjid|basilica|abbey|ghat|stupa|monastery/i.test(t) ? 'temples'
    : /park|garden|lake|falls|waterfall|island|viewpoint|cave|dam|reserve|sanctuary|harbour|harbor/i.test(t) ? 'nature' : /fort|palace|castle|tomb|mausoleum|monument|memorial|gate/i.test(t) ? 'history' : /market|bazaar/i.test(t) ? 'shopping' : 'attractions';
const landmarks = {
    name: 'search_landmarks', ttlMs: 30 * DAY,
    description: 'Notable landmarks and sights near a coordinate from Wikipedia (free backup when OpenStreetMap is busy). No restaurants or opening hours.',
    inputSchema: { type: 'object', properties: { lat: { type: 'number' }, lon: { type: 'number' }, radius_m: { type: 'integer' }, limit: { type: 'integer' } }, required: ['lat', 'lon'] },
    async handler({ lat, lon, radius_m = 10000, limit = 25 }, env) {
        const j = await env.http.json(`https://en.wikipedia.org/w/api.php?${(0, util_1.qs)({ action: 'query', list: 'geosearch', gscoord: `${lat}|${lon}`, gsradius: Math.min(10000, radius_m), gslimit: 500, format: 'json', formatversion: 2 })}`, { retries: 1, timeoutMs: 15000 });
        const rows = (j.query && j.query.geosearch) || [];
        let keep = rows.filter((r) => LM_POS.test(r.title) && !LM_NEG.test(r.title));
        if (keep.length < 6)
            keep = [...keep, ...rows.filter((r) => !LM_NEG.test(r.title) && !keep.includes(r))].slice(0, 12);
        const out = keep.slice(0, limit).map((r) => {
            const key = lmCategory(r.title), meta = META[key];
            return { id: `wiki/${r.pageid}`, name: r.title, lat: r.lat, lon: r.lon, category: meta.category, interest: 'attractions', indoor: meta.indoor, durationMin: meta.minutes, score: 3.8, fee: 'unknown', costInr: meta.costInr,
                mapLink: (0, util_1.mapLink)(r.lat, r.lon), osmUrl: `https://en.wikipedia.org/?curid=${r.pageid}` };
        });
        return { source: 'wikipedia-geosearch', places: out };
    },
};
// ------------------------------------------------------------------ flights (Google Flights via SerpApi: free plan = 250 searches/month)
const isoLocal = (t) => t.replace(' ', 'T').slice(0, 16) + ':00';
const flights = {
    name: 'search_flights', ttlMs: HOUR,
    description: 'One-way flight offers (real Google Flights data via SerpApi). Prices are per person.',
    inputSchema: { type: 'object', properties: { origin: { type: 'string' }, destination: { type: 'string' }, date: { type: 'string' }, currency: { type: 'string' }, gl: { type: 'string' } }, required: ['origin', 'destination', 'date'] },
    async handler({ origin, destination, date, currency = 'INR', gl = 'in' }, env) {
        const key = env.settings.serpApiKey;
        if (!key)
            throw new Error('No SerpApi key set (Settings screen).');
        const j = await env.http.json(`https://serpapi.com/search.json?${(0, util_1.qs)({ engine: 'google_flights', departure_id: origin, arrival_id: destination, outbound_date: date, type: 2, adults: 1, currency, hl: 'en', gl, api_key: key })}`);
        if (j.error) {
            if (/hasn't returned any results|no results/i.test(j.error))
                return { source: 'google-flights-via-serpapi', offers: [], note: String(j.error).slice(0, 120) };
            throw new Error(`SerpApi: ${j.error}`);
        }
        const seen = new Set(), offers = [];
        for (const g of [...(j.best_flights || []), ...(j.other_flights || [])]) {
            const segs = g.flights || [];
            if (!segs.length || typeof g.price !== 'number')
                continue;
            const first = segs[0], last = segs[segs.length - 1];
            const dep = first.departure_airport?.time, arr = last.arrival_airport?.time;
            if (!dep || !arr)
                continue;
            const nums = segs.map((s) => String(s.flight_number || '').replace(/\s+/g, '')).join('+');
            const sig = `${nums}@${isoLocal(dep)}`;
            if (seen.has(sig))
                continue;
            seen.add(sig);
            offers.push({ id: sig, signature: sig, airline: first.airline || 'Airline', flightNumbers: nums, origin: first.departure_airport?.id || origin, destination: last.arrival_airport?.id || destination,
                departTime: isoLocal(dep), arriveTime: isoLocal(arr), durationMin: g.total_duration || 0, stops: segs.length - 1, pricePerPerson: g.price, currency, bookingLink: j.search_metadata?.google_flights_url });
        }
        offers.sort((a, b) => a.pricePerPerson - b.pricePerPerson);
        return { source: 'google-flights-via-serpapi', offers: offers.slice(0, 10) };
    },
};
// ------------------------------------------------------------------ hotels (Google Hotels via SerpApi)
const hotels = {
    name: 'search_hotels', ttlMs: 3 * HOUR,
    description: 'Hotel offers with real prices (Google Hotels via SerpApi). Prices are for ONE room with the given number of adults for the whole stay.',
    inputSchema: { type: 'object', properties: { query: { type: 'string' }, check_in: { type: 'string' }, check_out: { type: 'string' }, adults: { type: 'integer' }, nights: { type: 'integer' }, currency: { type: 'string' }, gl: { type: 'string' } }, required: ['query', 'check_in', 'check_out'] },
    async handler({ query, check_in, check_out, adults = 2, nights = 1, currency = 'INR', gl = 'in' }, env) {
        const key = env.settings.serpApiKey;
        if (!key)
            throw new Error('No SerpApi key set (Settings screen).');
        const j = await env.http.json(`https://serpapi.com/search.json?${(0, util_1.qs)({ engine: 'google_hotels', q: `hotels in ${query}`, check_in_date: check_in, check_out_date: check_out, adults, currency, gl, hl: 'en', api_key: key })}`);
        if (j.error) {
            if (/hasn't returned any results|no results/i.test(j.error))
                return { source: 'google-hotels-via-serpapi', hotels: [] };
            throw new Error(`SerpApi: ${j.error}`);
        }
        const out = [];
        for (const p of j.properties || []) {
            const perNight = p.rate_per_night?.extracted_lowest, totalRaw = p.total_rate?.extracted_lowest;
            const total = typeof totalRaw === 'number' ? totalRaw : typeof perNight === 'number' ? perNight * nights : null;
            if (!p.name || total == null)
                continue;
            out.push({ id: String(p.property_token || p.name), name: p.name, rating: p.overall_rating, stars: p.extracted_hotel_class, lat: p.gps_coordinates?.latitude, lon: p.gps_coordinates?.longitude,
                perNight: (0, util_1.round2)(typeof perNight === 'number' ? perNight : total / nights), total: (0, util_1.round2)(total), perRoomTotal: (0, util_1.round2)(total), currency, link: p.link, rooms: 1, adultsPerRoom: adults });
        }
        out.sort((a, b) => a.total - b.total);
        return { source: 'google-hotels-via-serpapi', hotels: out.slice(0, 20) };
    },
};
// ------------------------------------------------------------------ exchange rates (free, no key)
const fx = {
    name: 'get_exchange_rates', ttlMs: 12 * HOUR,
    description: 'Live exchange rates per 1 INR (used to scale cost estimates into the traveller\'s currency).',
    inputSchema: { type: 'object', properties: {} },
    async handler(_a, env) {
        const j = await env.http.json('https://open.er-api.com/v6/latest/INR', { retries: 1, timeoutMs: 12000 });
        if (j.result !== 'success' || !j.rates)
            throw new Error('FX service returned no rates');
        const rates = {};
        for (const c of util_1.CURRENCIES)
            if (typeof j.rates[c] === 'number')
                rates[c] = j.rates[c];
        return { source: 'open.er-api.com', rates: { ...util_1.FALLBACK_FX, ...rates }, updated: j.time_last_update_utc };
    },
};
exports.TOOLS = [geocode, weather, places, landmarks, flights, hotels, fx];
const toolByName = (n) => exports.TOOLS.find((t) => t.name === n);
exports.toolByName = toolByName;
/** Checks a SerpApi key without using a search. */
async function checkSerpApiKey(http, key) {
    const j = await http.json(`https://serpapi.com/account.json?${(0, util_1.qs)({ api_key: key })}`, { retries: 0, timeoutMs: 15000 });
    if (j.error)
        throw new Error(j.error);
    return { plan: j.plan_name, perMonth: j.searches_per_month, left: j.total_searches_left ?? j.plan_searches_left, used: j.this_month_usage };
}
