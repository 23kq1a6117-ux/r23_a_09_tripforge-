import { PlanContext } from './context';
import { Costs, DayPlan, TripRequest } from './types';
import { daysBetween } from './util';

export const FOOD_INR_PER_PERSON_DAY = { budget: 600, standard: 1200, premium: 2800 };
const round = (n: number) => Math.round(n * 100) / 100;

export function computeCosts(req: TripRequest, flights: any, hotels: any, itinerary: { days: DayPlan[] } | undefined, fxPerInr: number): Costs {
  const missing: string[] = [];
  const out = flights?.outbound?.selected, ret = flights?.return?.selected;
  let fl: number | null = null;
  if (out || ret) fl = ((out?.pricePerPerson || 0) + (ret?.pricePerPerson || 0)) * req.travellers;
  else if (req.manualFlightCost) fl = req.manualFlightCost;
  if ((out && !ret) || (!out && ret)) { missing.push(out ? 'return flight' : 'outbound flight'); }
  if (fl === null && !(flights?.skipped && flights?.reason?.startsWith('Origin and destination')) && !!req.origin) missing.push('flights');
  const nights = daysBetween(req.startDate, req.endDate);
  let hotel: number | null = null;
  if (hotels?.selected) hotel = hotels.selected.total; else if (req.manualHotelPerNight && nights > 0) hotel = req.manualHotelPerNight * nights;
  if (hotel === null && nights > 0) missing.push('hotel');
  const days = itinerary?.days || [];
  const activities = days.reduce((s, d) => s + d.activities.reduce((a, x) => a + x.estCost, 0), 0);
  const km = days.reduce((s, d) => s + d.distanceKm, 0);
  const vehicles = Math.ceil(req.travellers / 4);
  const hasFlights = fl !== null && fl > 0;
  const food = (days.length || 1) * FOOD_INR_PER_PERSON_DAY[req.foodStyle] * req.travellers * fxPerInr;
  const transport = (km * 14 + (hasFlights ? 1000 : 0)) * vehicles * fxPerInr;
  const total = round((fl || 0) + (hotel || 0) + food + activities + transport);
  return { flights: fl === null ? null : round(fl), hotel: hotel === null ? null : round(hotel), food: round(food), activities: round(activities), transport: round(transport), total, budget: req.budget, currency: req.currency,
    withinBudget: total <= req.budget, shortfall: round(Math.max(0, total - req.budget)), missing };
}

export function budgetAgent(ctx: PlanContext) {
  const m = ctx.memory;
  const c = computeCosts(ctx.request, m.read('flights'), m.read('hotels'), m.read('itinerary'), ctx.fxPerInr);
  m.write('budget_agent', 'budget', c);
  return c;
}
