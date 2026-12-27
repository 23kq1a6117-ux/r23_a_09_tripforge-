// Hallucination guard: every flight, hotel, place and forecast in the final plan must appear in a logged tool result.
import { ToolLogEntry, Plan } from './types';

export function checkFacts(plan: Pick<Plan, 'flights' | 'hotel' | 'days' | 'costs'>, log: ToolLogEntry[]) {
  const sup = { flight: new Set<string>(), hotel: new Set<string>(), place: new Set<string>(), weather: new Set<string>() };
  for (const e of log) {
    if (e.status !== 'ok' || !e.result) continue;
    (e.result.offers || []).forEach((o: any) => sup.flight.add(`${o.signature}|${o.pricePerPerson}`));
    (e.result.hotels || []).forEach((h: any) => sup.hotel.add(`${h.id}|${h.perRoomTotal}`));
    (e.result.places || []).forEach((p: any) => sup.place.add(`${p.id}|${p.name}`));
    (e.result.days || []).forEach((d: any) => sup.weather.add(d.date));
  }
  const facts: { kind: keyof typeof sup; key: string; label: string }[] = [];
  for (const leg of ['outbound', 'return'] as const) { const f = plan.flights?.[leg]; if (f) facts.push({ kind: 'flight', key: `${f.signature}|${f.pricePerPerson}`, label: `${leg} flight ${f.flightNumbers}` }); }
  if (plan.hotel) facts.push({ kind: 'hotel', key: `${plan.hotel.id}|${plan.hotel.perRoomTotal}`, label: `hotel ${plan.hotel.name}` });
  for (const d of plan.days) {
    if (d.weather && d.weather.kind !== 'none') facts.push({ kind: 'weather', key: d.date, label: `weather ${d.date}` });
    for (const a of d.activities) if (!a.generic) facts.push({ kind: 'place', key: `${a.placeId}|${a.name}`, label: `place ${a.name}` });
  }
  const bad = facts.filter((f) => !sup[f.kind].has(f.key)).map((f) => f.label);
  const c = plan.costs;
  const arithmeticOk = Math.abs((c.flights || 0) + (c.hotel || 0) + c.food + c.activities + c.transport - c.total) < 0.05;
  return { factsChecked: facts.length, factsSupported: facts.length - bad.length, unsupported: bad, hallucinationRate: facts.length ? Math.round((bad.length / facts.length) * 10000) / 10000 : 0, arithmeticOk };
}
