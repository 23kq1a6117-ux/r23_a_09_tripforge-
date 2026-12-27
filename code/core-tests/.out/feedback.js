"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyFeedback = applyFeedback;
const tools_1 = require("./tools");
/** Turns "request changes" text into updated trip constraints (simple, predictable keyword rules). */
function applyFeedback(req, text) {
    const t = (text || '').toLowerCase(), r = { ...req, interests: [...req.interests] }, changes = [];
    if (/hotel|stay|room/.test(t) && /cheap|lower|less|budget|afford/.test(t)) {
        r.hotelCapFactor = Math.round((r.hotelCapFactor ?? 1) * 0.7 * 1000) / 1000;
        changes.push('Looking for a cheaper hotel');
    }
    if (/hotel|stay|room/.test(t) && /luxur|better|upgrade|nicer|premium/.test(t)) {
        r.hotelCapFactor = Math.round((r.hotelCapFactor ?? 1) * 1.3 * 1000) / 1000;
        changes.push('Allowing a better hotel');
    }
    if (/indoor|no outdoor|avoid outdoor|rain/.test(t)) {
        r.avoidOutdoor = true;
        changes.push('Indoor places only');
    }
    for (const i of tools_1.KNOWN_INTERESTS) {
        const word = i.replace(/s$/, '');
        if (new RegExp(`(no|without|skip|remove|avoid|less)\\s+${word}`).test(t)) {
            if (r.interests.includes(i)) {
                r.interests = r.interests.filter((x) => x !== i);
                changes.push(`Removed ${i}`);
            }
        }
        else if (new RegExp(`\\b${word}`).test(t) && !r.interests.includes(i)) {
            r.interests.push(i);
            changes.push(`Added ${i}`);
        }
    }
    const m = /budget\s*(?:to|of|is|:)?\s*(?:rs\.?|inr|usd|eur|₹|\$)?\s*(\d[\d,]*)/.exec(t);
    if (m) {
        r.budget = parseFloat(m[1].replace(/,/g, ''));
        changes.push(`Budget set to ${r.budget}`);
    }
    if (/(cheap|food).*(eat|meal|food)|eat cheap|cheap food/.test(t)) {
        r.foodStyle = 'budget';
        changes.push('Budget meals');
    }
    return { request: r, changes };
}
