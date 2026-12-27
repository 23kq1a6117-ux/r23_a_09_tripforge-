import { Cache, MemoryCache } from './cache';
import { ToolGateway } from './gateway';
import { Http } from './net';
import { TOOLS } from './tools';
import { Settings } from './types';
import { addDays, stable, todayISO } from './util';
import { checkSerpApiKey, toolByName } from './tools';

export * from './types';
export * from './util';
export { planTrip, validateRequest } from './orchestrator';
export { nearestAirports, AIRPORTS, isIata } from './airports';
export { TOOLS, KNOWN_INTERESTS, checkSerpApiKey } from './tools';
export { MemoryCache } from './cache';
export type { Cache, CacheEntry } from './cache';
export { Http } from './net';
export { ToolGateway } from './gateway';
export { applyFeedback } from './feedback';

/** Builds the engine. In the app: pass an AsyncStorage-backed cache. In tests: pass a fake fetch. */
export function createEngine(opts: { settings: Settings; cache?: Cache; fetchFn?: (url: string, init?: any) => Promise<any>; timeScale?: number }) {
  const http = new Http(opts.fetchFn);
  if (opts.timeScale !== undefined) http.timeScale = opts.timeScale;
  const settings = opts.settings;
  const gateway = new ToolGateway(TOOLS, { http, settings }, opts.cache || new MemoryCache());
  return { http, gateway, settings, cache: opts.cache || (gateway as any).cache as Cache };
}
export type Engine = ReturnType<typeof createEngine>;

/** Runs one tool outside a plan (used for place search-as-you-type), with caching. */
export async function quickTool(engine: Engine, name: string, args: any): Promise<any> {
  const tool = toolByName(name);
  if (!tool) throw new Error('Unknown tool ' + name);
  const key = `${name}:${stable(args)}`, hit = await engine.cache.get(key);
  if (hit) return hit.value;
  const v = await tool.handler(args, { http: engine.http, settings: engine.settings });
  await engine.cache.set(key, v, tool.ttlMs);
  return v;
}

export interface CheckResult { name: string; ok: boolean; detail: string; ms: number; hint?: string }
const hintFor = (msg: string): string => {
  const m = msg.replace(/https?:\/\/\S+/g, ''); // ignore URLs: they contain words like "limit"
  if (/Invalid API key|invalid.*key/i.test(m) || (/serpapi/i.test(m) && /HTTP 40[13]\b/.test(m))) return 'The SerpApi key looks wrong. Copy it again from serpapi.com/manage-api-key.';
  if (/run out of searches|out of searches|quota|plan limit|searches? (are|is) used up/i.test(m)) return 'Your free monthly SerpApi searches are used up. They reset next month.';
  if (/HTTP 404/.test(m)) return 'The service did not know that address. Update the app, or tell the developer the first line of this message.';
  if (/429|busy|50[234]/.test(m)) return 'The free service is busy. Wait a minute and try again (the app retries automatically).';
  if (/Network request failed|failed|abort/i.test(m)) return 'No internet, a firewall, or the service is down. Check your connection and try again.';
  return 'See the message above.';
};

/** Diagnostics for the Settings screen: tells the user exactly which data source works and which does not. */
export async function selfTest(engine: Engine, opts: { paid?: boolean } = {}): Promise<CheckResult[]> {
  const env = { http: engine.http, settings: engine.settings }, out: CheckResult[] = [];
  const step = async (name: string, fn: () => Promise<string>) => {
    const t0 = Date.now();
    try { out.push({ name, ok: true, detail: await fn(), ms: Date.now() - t0 }); }
    catch (e: any) { const m = String(e?.message || e); out.push({ name, ok: false, detail: m.slice(0, 200), ms: Date.now() - t0, hint: hintFor(m) }); }
  };
  const goa = { lat: 15.49, lon: 73.83 };
  await step('Place search (Open-Meteo geocoding)', async () => { const r = await toolByName('geocode_place')!.handler({ query: 'Goa' }, env); if (!r.results.length) throw new Error('no results'); return `${r.results.length} results, first: ${r.results[0].name}`; });
  await step('Weather (Open-Meteo)', async () => { const r = await toolByName('get_weather_forecast')!.handler({ lat: goa.lat, lon: goa.lon, start_date: addDays(todayISO(), 1), end_date: addDays(todayISO(), 2) }, env); if (!r.days.length) throw new Error('no days returned'); return `${r.days[0].summary}, rain chance ${r.days[0].precipProb ?? '?'}%`; });
  await step('Places (OpenStreetMap Overpass)', async () => { const r = await toolByName('search_places')!.handler({ ...goa, interests: ['beaches'], limit: 3 }, env); if (!r.places.length) throw new Error('no places returned'); return `${r.places.length}+ places via ${r.mirror.replace(/^https?:\/\//, '').split('/')[0]}, e.g. ${r.places[0].name}`; });
  await step('Landmarks backup (Wikipedia)', async () => { const r = await toolByName('search_landmarks')!.handler({ ...goa, limit: 5 }, env); if (!r.places.length) throw new Error('no landmarks returned'); return `${r.places.length} landmarks, e.g. ${r.places[0].name}`; });
  await step('Exchange rates', async () => { const r = await toolByName('get_exchange_rates')!.handler({}, env); return `1 INR = ${r.rates.USD} USD`; });
  if (engine.settings.serpApiKey) {
    await step('SerpApi key', async () => { const k = await checkSerpApiKey(engine.http, engine.settings.serpApiKey!); return `${k.plan || 'plan'}: ${k.left} searches left this month`; });
    if (opts.paid) {
      const d1 = addDays(todayISO(), 30), d2 = addDays(todayISO(), 31);
      await step('Flights (uses 1 search)', async () => { const r = await toolByName('search_flights')!.handler({ origin: 'HYD', destination: 'GOI', date: d1, currency: 'INR' }, env); if (!r.offers.length) throw new Error('0 offers returned'); return `${r.offers.length} offers, cheapest ${r.offers[0].pricePerPerson} INR (${r.offers[0].airline})`; });
      await step('Hotels (uses 1 search)', async () => { const r = await toolByName('search_hotels')!.handler({ query: 'Goa', check_in: d1, check_out: d2, adults: 2, nights: 1, currency: 'INR' }, env); if (!r.hotels.length) throw new Error('0 hotels returned'); return `${r.hotels.length} hotels, cheapest ${r.hotels[0].total} INR (${r.hotels[0].name})`; });
    }
  } else out.push({ name: 'SerpApi key', ok: false, detail: 'No key saved', ms: 0, hint: 'Optional. Add a free key to get real flight and hotel prices.' });
  return out;
}
