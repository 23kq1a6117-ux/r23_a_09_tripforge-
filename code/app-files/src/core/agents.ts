// Specialised agents. Each one reads constraints from the request / shared memory, gets external data ONLY through ctx.gateway
// (tool calls), and writes its findings to shared memory.
import { PlanContext } from './context';
import { nearestAirports, isIata } from './airports';
import { FlightOffer, HotelOffer, Place, WeatherDay } from './types';
import { bestFlight } from './flightrank';
import { addDays, daysBetween, haversineKm, isCountryPlace } from './util';

const gl = (ctx: PlanContext) => (ctx.request.origin?.countryCode || ctx.request.destination.countryCode || 'in').toLowerCase();

export async function flightAgent(ctx: PlanContext) {
  const A = 'flight_agent', req = ctx.request, key = ctx.settings.serpApiKey;
  ctx.emit('agent_started', A, 'Looking for flights');
  const skip = (reason: string) => { ctx.memory.write(A, 'flights', { skipped: true, reason, manual: req.manualFlightCost ?? null }); ctx.emit('agent_finished', A, reason); };
  if (!req.origin) return skip('No starting city given, so flights are not planned.');
  const forced = (c?: string) => (c && isIata(c) ? [c.toUpperCase()] : null);
  const origins = forced(req.originAirport) || nearestAirports(req.origin.lat, req.origin.lon, 450, 3).map((a) => a.code);
  const dests = forced(req.destinationAirport) || nearestAirports(req.destination.lat, req.destination.lon, 300, 2).map((a) => a.code);
  if (!origins.length || !dests.length) return skip(`No airport found near ${!origins.length ? req.origin.name : req.destination.name}. Enter an airport code (for example HYD) under Advanced options.`);
  if (origins.length === 1 && dests.length === 1 && origins[0] === dests[0]) return skip('Origin and destination use the same airport, so flights are not needed.');
  if (!key) return skip(req.manualFlightCost ? 'Using the flight cost you entered.' : 'No SerpApi key: add a free key in Settings to see real flight prices, or enter your own flight cost.');

  const search = (from: string, to: string, date: string) => ctx.gateway.call(ctx, A, 'search_flights', { origin: from, destination: to, date, currency: req.currency, gl: gl(ctx) }, { fresh: ctx.fresh });
  // Long-haul flights usually leave the day before and land on the trip's first day, so search that day too (otherwise the best flights are missed)
  const far = haversineKm(req.origin.lat, req.origin.lon, req.destination.lat, req.destination.lon) > 2500;
  const outDates = far ? [req.startDate, addDays(req.startDate, -1)] : [req.startDate];
  const errors: string[] = [], tried: string[] = [];
  let pair: { o: string; d: string } | null = null, outbound: FlightOffer[] = [], attempts = 0;
  search_pairs: for (const o of origins) for (const d of dests) {
    if (o === d) continue;
    if (attempts++ >= 3) break search_pairs; // each attempt costs free SerpApi searches, so stop after 3 airport pairs
    tried.push(`${o} to ${d}`);
    const res = await Promise.allSettled(outDates.map((dt) => search(o, d, dt)));
    const offers: FlightOffer[] = [];
    res.forEach((r) => { if (r.status === 'fulfilled') offers.push(...(r.value.offers as FlightOffer[])); else errors.push(`outbound ${o} to ${d}: ${r.reason?.message || r.reason}`); });
    if (offers.length) { pair = { o, d }; outbound = offers; break search_pairs; }
  }
  const mem: any = { skipped: false, errors, source: 'google-flights-via-serpapi', airports: pair ? { origin: pair.o, destination: pair.d } : null,
    outbound: { candidates: [] as FlightOffer[], selected: null }, return: { candidates: [] as FlightOffer[], selected: null } };
  const uniq = (l: FlightOffer[]) => { const seen = new Set<string>(); return l.filter((x) => (seen.has(x.signature) ? false : (seen.add(x.signature), true))).sort((a, b) => a.pricePerPerson - b.pricePerPerson); };
  if (pair) {
    mem.outbound.candidates = uniq(outbound); mem.outbound.selected = bestFlight(req, 'outbound', mem.outbound.candidates, ctx.fxPerInr);
    try { const r = await search(pair.d, pair.o, req.endDate); mem.return.candidates = uniq(r.offers); mem.return.selected = bestFlight(req, 'return', mem.return.candidates, ctx.fxPerInr); if (!r.offers.length) errors.push(`No return flights found for ${pair.d} to ${pair.o} on ${req.endDate}${r.note ? ` (${r.note})` : ''}.`); }
    catch (e: any) { errors.push(`return ${pair.d} to ${pair.o}: ${e?.message || e}`); }
  } else if (!errors.length) errors.push(`Google Flights returned no flights for ${tried.join(', ')} on ${outDates.join(' or ')}. Try other dates or type airport codes under Advanced options.`);
  ctx.memory.write(A, 'flights', mem);
  ctx.emit('agent_finished', A, pair ? `${mem.outbound.candidates.length} outbound and ${mem.return.candidates.length} return options (${pair.o} to ${pair.d})` : 'No flights found');
}

export async function hotelAgent(ctx: PlanContext) {
  const A = 'hotel_agent', req = ctx.request, key = ctx.settings.serpApiKey;
  ctx.emit('agent_started', A, 'Looking for hotels');
  const nights = daysBetween(req.startDate, req.endDate);
  const skip = (reason: string) => { ctx.memory.write(A, 'hotels', { skipped: true, reason, manualPerNight: req.manualHotelPerNight ?? null }); ctx.emit('agent_finished', A, reason); };
  if (nights < 1) return skip('Day trip: no hotel needed.');
  if (!key) return skip(req.manualHotelPerNight ? 'Using the hotel price you entered.' : 'No SerpApi key: add a free key in Settings to see real hotel prices, or enter your own hotel price.');
  const rooms = Math.ceil(req.travellers / 2), perRoom = Math.min(2, req.travellers);
  try {
    const d = req.destination;
    if (isCountryPlace(d)) throw new Error(`${d.name} is a whole country. Pick a city (for example its capital) as the destination so hotels and places are in one place.`);
    // "Tokyo, Japan" (city + country) so Google Hotels never returns another city with a similar name
    const parts = [d.name, d.admin && d.admin !== d.name ? d.admin : '', d.country && d.country !== d.name ? d.country : ''].filter(Boolean);
    const query = parts.join(', ');
    const r = await ctx.gateway.call(ctx, A, 'search_hotels', { query, check_in: req.startDate, check_out: req.endDate, adults: perRoom, nights, currency: req.currency, gl: gl(ctx) }, { fresh: ctx.fresh });
    const all: HotelOffer[] = (r.hotels as HotelOffer[]).map((h) => ({ ...h, rooms, total: Math.round(h.perRoomTotal * rooms * 100) / 100, perNight: Math.round((h.perRoomTotal * rooms / nights) * 100) / 100 }));
    // Keep only hotels that are really in the destination (Google can return a nearby city or the other end of the country)
    const MAX_KM = 60, near = all.filter((h) => h.lat == null || h.lon == null || haversineKm(d.lat, d.lon, h.lat, h.lon) <= MAX_KM);
    const errors: string[] = [];
    if (all.length && !near.length) errors.push(`Google Hotels returned ${all.length} hotel(s), but none within ${MAX_KM} km of ${d.name}, so no hotel was chosen. Enter your own hotel price under Advanced options.`);
    else if (near.length < all.length) errors.push(`${all.length - near.length} hotel(s) far from ${d.name} were ignored.`);
    const list = near.slice().sort((a, b) => a.total - b.total);
    const cap = req.budget * 0.35 * (req.hotelCapFactor ?? 1);
    const selected = pickHotel(list, cap);
    ctx.memory.write(A, 'hotels', { skipped: false, candidates: list, selected, nights, rooms, cap, source: 'google-hotels-via-serpapi', errors });
    ctx.emit('agent_finished', A, `${list.length} hotels${selected ? `, picked ${selected.name}` : ''}`);
  } catch (e: any) {
    ctx.memory.write(A, 'hotels', { skipped: false, candidates: [], selected: null, nights, rooms, errors: [e?.message || String(e)], source: 'none' });
    ctx.emit('agent_finished', A, 'No hotel data');
  }
}

const DORM = /(hostel|dorm|capsule|backpack|bunk|guest ?house)/i;
/** Best value inside the hotel budget: good rating first, regular hotels before hostels, then the lower price. */
export function pickHotel(list: HotelOffer[], cap: number): HotelOffer | null {
  if (!list.length) return null;
  const within = list.filter((h) => h.total <= cap), pool = within.length ? within : [list[0]]; // nothing within budget: the cheapest one
  const regular = pool.filter((h) => !DORM.test(h.name)), use = regular.length ? regular : pool;
  const score = (h: HotelOffer) => (h.rating ?? 3.5) + (h.stars ?? 0) * 0.15 - (cap > 0 ? 0.5 * (h.total / cap) : 0);
  return use.reduce((best, h) => (score(h) > score(best) ? h : best));
}

export async function weatherAgent(ctx: PlanContext) {
  const A = 'weather_agent', req = ctx.request;
  ctx.emit('agent_started', A, 'Checking the weather');
  try {
    const r = await ctx.gateway.call(ctx, A, 'get_weather_forecast', { lat: +req.destination.lat.toFixed(3), lon: +req.destination.lon.toFixed(3), start_date: req.startDate, end_date: req.endDate }, { fresh: ctx.fresh });
    const days: Record<string, WeatherDay> = {};
    (r.days as WeatherDay[]).forEach((d) => (days[d.date] = d));
    ctx.memory.write(A, 'weather', { source: r.source, days, errors: [] });
    ctx.emit('agent_finished', A, `Rain expected on ${(r.days as WeatherDay[]).filter((d) => d.rainy).length} day(s)`);
  } catch (e: any) {
    ctx.memory.write(A, 'weather', { source: 'none', days: {}, errors: [e?.message || String(e)] });
    ctx.emit('agent_finished', A, 'No weather data');
  }
}

export async function fetchPlaces(ctx: PlanContext, agent: string, interests: string[]) {
  const c = ctx.request.destination;
  try {
    const r = await ctx.gateway.call(ctx, agent, 'search_places', { lat: +c.lat.toFixed(3), lon: +c.lon.toFixed(3), interests, limit: 25 });
    return { items: r.places as Place[], errors: [] as string[] };
  } catch (e: any) { return { items: [] as Place[], errors: [String(e?.message || e)] }; }
}

export async function placesAgent(ctx: PlanContext) {
  const A = 'places_agent', req = ctx.request, c = req.destination;
  ctx.emit('agent_started', A, 'Finding places that match your interests');
  const interests = req.interests.slice(0, 5);
  if (!interests.length) interests.push('attractions');
  if (!interests.includes('food')) interests.push('food');
  let { items, errors } = await fetchPlaces(ctx, A, interests);
  const nonFood = () => items.filter((p) => p.category !== 'food').length;
  const missing = interests.filter((i) => i !== 'food' && !errors.length && !items.some((p) => p.interest === (i === 'beach' ? 'beaches' : i)));
  let backup = false;
  if (errors.length || nonFood() < 4) {
    // OpenStreetMap busy or very few matches: add notable landmarks from Wikipedia so no day is empty
    try {
      const r = await ctx.gateway.call(ctx, A, 'search_landmarks', { lat: +c.lat.toFixed(3), lon: +c.lon.toFixed(3), radius_m: 10000, limit: 60 });
      items = [...items, ...(r.places as Place[])]; backup = (r.places as Place[]).length > 0;
      if (backup) ctx.emit('agent_finished', A, `Added ${r.places.length} landmarks from Wikipedia`);
    } catch (e: any) { errors = [...errors, `Wikipedia landmarks: ${String(e?.message || e)}`]; }
  }
  const seen = new Set<string>(), unique = items.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
  const sources = [...new Set(unique.map((p) => (p.id.startsWith('wiki/') ? 'wikipedia-geosearch' : 'openstreetmap-overpass')))];
  ctx.memory.write(A, 'places', { items: unique, searched: interests, errors, missing, backup, source: sources.join('+') || 'none' });
  ctx.emit('agent_finished', A, `${unique.length} real places found`);
}
