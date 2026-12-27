"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkFacts = checkFacts;
function checkFacts(plan, log) {
    const sup = { flight: new Set(), hotel: new Set(), place: new Set(), weather: new Set() };
    for (const e of log) {
        if (e.status !== 'ok' || !e.result)
            continue;
        (e.result.offers || []).forEach((o) => sup.flight.add(`${o.signature}|${o.pricePerPerson}`));
        (e.result.hotels || []).forEach((h) => sup.hotel.add(`${h.id}|${h.perRoomTotal}`));
        (e.result.places || []).forEach((p) => sup.place.add(`${p.id}|${p.name}`));
        (e.result.days || []).forEach((d) => sup.weather.add(d.date));
    }
    const facts = [];
    for (const leg of ['outbound', 'return']) {
        const f = plan.flights?.[leg];
        if (f)
            facts.push({ kind: 'flight', key: `${f.signature}|${f.pricePerPerson}`, label: `${leg} flight ${f.flightNumbers}` });
    }
    if (plan.hotel)
        facts.push({ kind: 'hotel', key: `${plan.hotel.id}|${plan.hotel.perRoomTotal}`, label: `hotel ${plan.hotel.name}` });
    for (const d of plan.days) {
        if (d.weather && d.weather.kind !== 'none')
            facts.push({ kind: 'weather', key: d.date, label: `weather ${d.date}` });
        for (const a of d.activities)
            if (!a.generic)
                facts.push({ kind: 'place', key: `${a.placeId}|${a.name}`, label: `place ${a.name}` });
    }
    const bad = facts.filter((f) => !sup[f.kind].has(f.key)).map((f) => f.label);
    const c = plan.costs;
    const arithmeticOk = Math.abs((c.flights || 0) + (c.hotel || 0) + c.food + c.activities + c.transport - c.total) < 0.05;
    return { factsChecked: facts.length, factsSupported: facts.length - bad.length, unsupported: bad, hallucinationRate: facts.length ? Math.round((bad.length / facts.length) * 10000) / 10000 : 0, arithmeticOk };
}
