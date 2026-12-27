// Run:  node build.js && node --test
const test = require('node:test'), assert = require('node:assert/strict');
const core = require('./.out/index.js'), { makeFetch, C, addDays, iso } = require('./fixtures.js');
const today = iso(Date.now());
const GOA = { name: 'Goa', lat: C.lat, lon: C.lon, countryCode: 'IN', admin: 'Goa' };
const HYD = { name: 'Hyderabad', lat: 17.385, lon: 78.4867, countryCode: 'IN', admin: 'Telangana' };
const req = (o = {}) => ({ origin: HYD, destination: GOA, startDate: addDays(today, 10), endDate: addDays(today, 12), travellers: 2, budget: 60000, currency: 'INR', interests: ['beaches', 'food', 'history'], foodStyle: 'standard', ...o });
const engine = (fetchOpts, key = 'test-key') => { const f = makeFetch(fetchOpts); const e = core.createEngine({ settings: { serpApiKey: key }, fetchFn: f, timeScale: 0 }); return { f, ...e }; };
const run = (e, r, opts) => { const events = []; return core.planTrip(r, { gateway: e.gateway, settings: e.settings }, (ev) => events.push(ev), opts).then((p) => ({ p, events })); };

test('full plan with live-style data', async () => {
  const e = engine(); const { p, events } = await run(e, req());
  assert.equal(p.days.length, 3);
  assert.ok(p.days.every((d) => d.activities.length >= 2), 'every day has activities');
  assert.ok(p.hotel, 'hotel chosen'); assert.ok(p.flights.outbound && p.flights.return);
  assert.equal(p.verification.hallucinationRate, 0, JSON.stringify(p.verification.unsupported));
  assert.ok(p.verification.arithmeticOk);
  assert.equal(p.dataSources.flights, 'google-flights-via-serpapi'); assert.equal(p.dataSources.places, 'openstreetmap-overpass');
  assert.ok(p.costs.flights > 0 && p.costs.hotel > 0);
  assert.ok(p.mapPoints.length >= 6); assert.ok(p.days.every((d) => d.tip));
  const types = new Set(events.map((x) => x.type));
  for (const t of ['plan_started', 'tool_call', 'agent_finished', 'verifying', 'plan_ready']) assert.ok(types.has(t), t);
});

test('schedule is valid: no overlaps, ends by 19:30', async () => {
  const { p } = await run(engine(), req());
  for (const d of p.days) { let prev = '00:00'; for (const a of d.activities) { assert.ok(a.start >= prev && a.end > a.start); prev = a.end; } assert.ok(prev <= '19:30'); }
});

test('overnight flight that wastes a day is never selected (dates fit)', async () => {
  const { p } = await run(engine(), req());
  assert.ok(p.flights.outbound.arriveTime.slice(0, 10) <= p.request.startDate && p.flights.outbound.arriveTime.slice(11, 16) <= '14:00');
  assert.ok(p.flights.return.departTime.slice(11, 16) >= '15:00');
  assert.ok(!p.conflicts.some((c) => c.type === 'date_clash'), 'chosen up front, so nothing to fix later');
});

test('rainy day gets indoor places only', async () => {
  const rain = addDays(today, 11);
  const { p } = await run(engine({ rainDates: [rain] }), req({ interests: ['beaches', 'food', 'museums'] }));
  const day = p.days.find((d) => d.date === rain);
  assert.ok(day.weather.rainy); assert.deepEqual(day.activities.filter((a) => !a.indoor), []);
  assert.match(day.tip, /Rain/);
});

test('tight budget triggers cost-saving steps; impossible budget reports the shortfall', async () => {
  const loose = (await run(engine(), req({ budget: 500000 }))).p;
  const tight = (await run(engine(), req({ budget: Math.round(loose.costs.total * 0.9), hotelCapFactor: 4 }))).p; // high hotel cap: the agent picks an expensive hotel first, the resolver must fix it
  assert.ok(tight.resolutions.some((r) => r.conflict === 'over_budget'));
  assert.ok(tight.costs.total < loose.costs.total);
  const impossible = (await run(engine(), req({ budget: 3000 }))).p;
  assert.equal(impossible.costs.withinBudget, false); assert.ok(impossible.costs.shortfall > 0);
  assert.ok(impossible.resolutions.some((r) => !r.resolved && r.conflict === 'over_budget'));
  assert.ok(impossible.notices.some((n) => /over budget/.test(n)));
});

test('no SerpApi key: flights and hotels skipped honestly, manual costs used', async () => {
  const e = engine({}, '');
  const a = (await run(e, req())).p;
  assert.equal(a.flights, null); assert.equal(a.hotel, null);
  assert.deepEqual(a.costs.missing.sort(), ['flights', 'hotel']);
  assert.ok(a.notices.some((n) => /SerpApi key/.test(n)));
  assert.ok(a.days.every((d) => d.activities.length > 0), 'places and weather still work with no key');
  const b = (await run(engine({}, ''), req({ manualFlightCost: 20000, manualHotelPerNight: 4000 }))).p;
  assert.equal(b.costs.flights, 20000); assert.equal(b.costs.hotel, 8000); assert.deepEqual(b.costs.missing, []);
  assert.equal(e.f.calls.filter((c) => c.url.includes('serpapi.com')).length, 0, 'no SerpApi searches were spent');
});

test('Overpass mirror failover', async () => {
  const e = engine({ failOverpassFirst: true }); const { p } = await run(e, req());
  assert.ok(p.mapPoints.length > 0); assert.ok(e.f.calls.some((c) => c.url.includes('kumi')));
});

test('all Overpass mirrors down: plan still returned with a clear notice', async () => {
  const { p } = await run(engine({ failOverpassAll: true }), req());
  assert.ok(p.notices.some((n) => /OpenStreetMap/.test(n))); assert.ok(p.mapPoints.length > 0, 'Wikipedia landmarks fill in'); assert.ok(p.days.every((d) => d.activities.some((a) => a.category !== 'food'))); assert.ok(p.hotel);
});

test('SerpApi error is reported, not fatal', async () => {
  const { p } = await run(engine({ serpError: 'Invalid API key. Your API key should be here: https://serpapi.com/manage-api-key' }), req());
  assert.equal(p.flights.outbound, null); assert.equal(p.hotel, null);
  assert.ok(p.notices.some((n) => /Invalid API key/.test(n))); assert.ok(p.days.length === 3);
});

test('no flights found for the route is handled', async () => {
  const { p } = await run(engine({ noFlights: true }), req());
  assert.equal(p.flights.outbound, null); assert.ok(p.costs.missing.includes('flights') || p.costs.flights === null);
});

test('weather beyond 16 days uses typical weather and says so', async () => {
  const { p } = await run(engine(), req({ startDate: addDays(today, 40), endDate: addDays(today, 42) }));
  assert.ok(p.days.every((d) => d.weather.kind === 'typical'));
  assert.ok(p.notices.some((n) => /typical weather/.test(n)));
});

test('cache: a second plan makes far fewer network calls; fresh bypasses flights/hotels cache', async () => {
  const e = engine(); await run(e, req()); const n1 = e.f.calls.length;
  const { p } = await run(e, req()); const n2 = e.f.calls.length - n1;
  assert.ok(p.toolCalls.cacheHits > 5); assert.ok(n2 < n1 / 3, `second run used ${n2} calls vs ${n1}`);
  const before = e.f.calls.filter((c) => c.url.includes('serpapi')).length;
  await run(e, req(), { fresh: true });
  assert.ok(e.f.calls.filter((c) => c.url.includes('serpapi')).length > before, 'fresh refetched prices');
});

test('exchange-rate failure falls back and other currencies work', async () => {
  const { p } = await run(engine({ fxFail: true }), req({ currency: 'USD', budget: 900 }));
  assert.equal(p.costs.currency, 'USD'); assert.ok(p.costs.food > 70 && p.costs.food < 100, `food ${p.costs.food}`); // 3 days x 1200 INR x 2 people x 0.0115 assert.ok(p.notices.some((n) => /fallback/.test(n)));
});

test('validation', async () => {
  const e = engine();
  await assert.rejects(run(e, req({ endDate: addDays(today, 5) })), /on or after/);
  await assert.rejects(run(e, req({ startDate: '2020-01-01', endDate: '2020-01-02' })), /past/);
  await assert.rejects(run(e, req({ travellers: 0 })), /Travellers/);
  await assert.rejects(run(e, req({ budget: -1 })), /Budget/);
  await assert.rejects(run(e, req({ endDate: addDays(today, 40) })), /14 days/);
  await assert.rejects(run(e, req({ destination: undefined })), /destination/i);
});

test('tools: geocoding, airports, key check', async () => {
  const e = engine(); const r = await core.TOOLS.find((t) => t.name === 'geocode_place').handler({ query: 'Goa' }, { http: e.http, settings: e.settings });
  assert.equal(r.results[0].name, 'Goa'); assert.equal(r.results[0].countryCode, 'IN');
  assert.equal(core.nearestAirports(17.385, 78.4867)[0].code, 'HYD'); assert.equal(core.nearestAirports(16.3067, 80.4365)[0].code, 'VGA'); // Guntur -> Vijayawada
  const k = await core.checkSerpApiKey(e.http, 'abc'); assert.equal(k.left, 240);
});

test('http: retries on 500 then succeeds; gives up on 404 without retrying', async () => {
  let n = 0; const http = new core.Http(async () => (++n < 3 ? { ok: false, status: 503, text: async () => 'busy' } : { ok: true, status: 200, text: async () => '{"a":1}' }));
  http.timeScale = 0; assert.deepEqual(await http.json('https://x.test/a', { retries: 2 }), { a: 1 }); assert.equal(n, 3);
  let m = 0; const h2 = new core.Http(async () => { m++; return { ok: false, status: 404, text: async () => 'nope' }; });
  h2.timeScale = 0; await assert.rejects(h2.json('https://x.test/b', { retries: 2 }), /404/); assert.equal(m, 1);
});

test('feedback rules', () => {
  const base = req();
  let r = core.applyFeedback(base, 'I want a cheaper hotel and add shopping, keep it indoor, no beaches, budget to 45,000');
  assert.ok(r.request.hotelCapFactor < 1); assert.ok(r.request.interests.includes('shopping')); assert.ok(!r.request.interests.includes('beaches'));
  assert.equal(r.request.avoidOutdoor, true); assert.equal(r.request.budget, 45000); assert.ok(r.changes.length >= 4);
  assert.equal(base.interests.includes('beaches'), true, 'original request is not mutated');
});

test('self test reports each source (and hints on failure)', async () => {
  const e = engine(); const ok = await core.selfTest(e, { paid: true });
  assert.ok(ok.every((c) => c.ok), JSON.stringify(ok.filter((c) => !c.ok)));
  assert.ok(ok.some((c) => /Flights/.test(c.name)) && ok.some((c) => /Hotels/.test(c.name)));
  const bad = engine({ failOverpassAll: true, serpError: 'Invalid API key' }); const res = await core.selfTest(bad, { paid: true });
  const places = res.find((c) => /Places/.test(c.name)); assert.equal(places.ok, false); assert.ok(places.hint);
  const none = await core.selfTest(engine({}, ''), {}); assert.ok(none.find((c) => c.name === 'SerpApi key').detail === 'No key saved');
});

test('quickTool caches geocoding lookups', async () => {
  const e = engine(); await core.quickTool(e, 'geocode_place', { query: 'Goa' }); const n = e.f.calls.length;
  const r = await core.quickTool(e, 'geocode_place', { query: 'Goa' }); assert.equal(e.f.calls.length, n); assert.equal(r.results[0].name, 'Goa');
});

test('OpenStreetMap AND Wikipedia down: days are still never empty', async () => {
  const { p } = await run(engine({ failOverpassAll: true, wikiFail: true }), req());
  assert.ok(p.days.every((d) => d.activities.length >= 2), JSON.stringify(p.days.map((d) => d.activities.length)));
  assert.ok(p.notices.some((n) => /walk through the city centre/.test(n)));
  assert.ok(p.days.every((d) => d.activities.some((a) => a.start < '12:00')));
});

test('a whole country is refused with a clear message', async () => {
  const JAPAN = { name: 'Japan', lat: 35.68, lon: 139.75, country: 'Japan', countryCode: 'JP', isCountry: true };
  assert.ok(core.validateRequest(req({ destination: JAPAN })).some((m) => /whole country/.test(m)));
  assert.ok(core.validateRequest(req({ destination: { name: 'Japan', lat: 35, lon: 139, country: 'Japan', countryCode: 'JP' } })).some((m) => /whole country/.test(m)), 'detected even without the flag (old cached results)');
  assert.deepEqual(core.validateRequest(req()), []);
});

test('hotels in another city are ignored, never picked', async () => {
  const { p } = await run(engine({ farHotels: true }), req());
  assert.equal(p.hotel, null); assert.ok(p.notices.some((n) => /none within 60 km/.test(n)));
});

test('hostels are not chosen over regular hotels', async () => {
  const { p } = await run(engine(), req());
  assert.ok(p.hotel && !/hostel/i.test(p.hotel.name), p.hotel && p.hotel.name);
});

test('flights: fewer stops win over a much longer cheaper journey', async () => {
  const TOKYO = { name: 'Tokyo', lat: 35.68, lon: 139.69, country: 'Japan', countryCode: 'JP', admin: 'Tokyo' };
  const { p } = await run(engine({ longHaulFlights: true }), req({ destination: TOKYO, startDate: addDays(today, 10), endDate: addDays(today, 12), budget: 900000 }));
  const ob = p.flights.outbound, rt = p.flights.return;
  assert.ok(ob && rt); assert.ok(ob.stops <= 1 && rt.stops <= 1, `stops ${ob.stops}/${rt.stops}`);
});
