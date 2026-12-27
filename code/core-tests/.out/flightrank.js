"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.flightFits = flightFits;
exports.flightScore = flightScore;
exports.bestFlight = bestFlight;
const util_1 = require("./util");
/** A flight must fit the trip dates AND leave a usable first/last day (arrive by 14:00, depart after 15:00). */
function flightFits(req, leg, o) {
    if (leg === 'outbound') {
        const d = o.arriveTime.slice(0, 10);
        return d < req.startDate || (d === req.startDate && (0, util_1.minutesOf)(o.arriveTime) <= 14 * 60);
    }
    const d = o.departTime.slice(0, 10);
    return d > req.endDate || (d === req.endDate && (0, util_1.minutesOf)(o.departTime) >= 15 * 60);
}
// Penalties are written in INR and scaled to the trip currency with fxPerInr.
const PER_STOP_INR = 3500, PER_HOUR_INR = 350, LOST_DAY_INR = 15000, NO_FIT_INR = 60000;
/** Price plus a "hassle cost" for stops, long journeys and lost days at the destination. Lower is better. */
function flightScore(req, leg, o, fxPerInr = 1) {
    let pen = o.stops * PER_STOP_INR + (Math.max(0, o.durationMin) / 60) * PER_HOUR_INR;
    if (!flightFits(req, leg, o))
        pen += NO_FIT_INR;
    else if (leg === 'outbound' && o.arriveTime.slice(0, 10) < req.startDate)
        pen += 0; // landing the day before is fine
    else if (leg === 'return' && o.departTime.slice(0, 10) > req.endDate)
        pen += LOST_DAY_INR; // leaving after the last day costs a hotel night
    if (leg === 'outbound' && o.departTime.slice(0, 10) < req.startDate && o.arriveTime.slice(0, 10) > req.startDate)
        pen += LOST_DAY_INR; // would land after day 1 starts
    return o.pricePerPerson + pen * fxPerInr;
}
function bestFlight(req, leg, list, fxPerInr = 1) {
    let best = null, bs = Infinity;
    for (const o of list) {
        const s = flightScore(req, leg, o, fxPerInr);
        if (s < bs || (s === bs && best && o.pricePerPerson < best.pricePerPerson)) {
            best = o;
            bs = s;
        }
    }
    return best;
}
