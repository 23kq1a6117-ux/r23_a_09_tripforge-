// Picks the best flight, not just the cheapest: a 2-stop, 30-hour trip that is 15,000 cheaper is rarely the better choice.
import { FlightOffer } from './types';
import { minutesOf } from './util';

/** A flight must fit the trip dates AND leave a usable first/last day (arrive by 14:00, depart after 15:00). */
export function flightFits(req: { startDate: string; endDate: string }, leg: 'outbound' | 'return', o: FlightOffer): boolean {
  if (leg === 'outbound') { const d = o.arriveTime.slice(0, 10); return d < req.startDate || (d === req.startDate && minutesOf(o.arriveTime) <= 14 * 60); }
  const d = o.departTime.slice(0, 10); return d > req.endDate || (d === req.endDate && minutesOf(o.departTime) >= 15 * 60);
}

// Penalties are written in INR and scaled to the trip currency with fxPerInr.
const PER_STOP_INR = 3500, PER_HOUR_INR = 350, LOST_DAY_INR = 15000, NO_FIT_INR = 60000;

/** Price plus a "hassle cost" for stops, long journeys and lost days at the destination. Lower is better. */
export function flightScore(req: { startDate: string; endDate: string }, leg: 'outbound' | 'return', o: FlightOffer, fxPerInr = 1): number {
  let pen = o.stops * PER_STOP_INR + (Math.max(0, o.durationMin) / 60) * PER_HOUR_INR;
  if (!flightFits(req, leg, o)) pen += NO_FIT_INR;
  else if (leg === 'outbound' && o.arriveTime.slice(0, 10) < req.startDate) pen += 0;                    // landing the day before is fine
  else if (leg === 'return' && o.departTime.slice(0, 10) > req.endDate) pen += LOST_DAY_INR;               // leaving after the last day costs a hotel night
  if (leg === 'outbound' && o.departTime.slice(0, 10) < req.startDate && o.arriveTime.slice(0, 10) > req.startDate) pen += LOST_DAY_INR; // would land after day 1 starts
  return o.pricePerPerson + pen * fxPerInr;
}

export function bestFlight(req: { startDate: string; endDate: string }, leg: 'outbound' | 'return', list: FlightOffer[], fxPerInr = 1): FlightOffer | null {
  let best: FlightOffer | null = null, bs = Infinity;
  for (const o of list) { const s = flightScore(req, leg, o, fxPerInr); if (s < bs || (s === bs && best && o.pricePerPerson < best.pricePerPerson)) { best = o; bs = s; } }
  return best;
}
