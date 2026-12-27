"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tripContext = tripContext;
exports.askAssistant = askAssistant;
// "Ask TripForge": answers user questions with Groq, using the open trip as context without web access.
const llm_1 = require("./llm");
const util_1 = require("./util");
function tripContext(p) {
    if (!p)
        return 'No trip is open.';
    return JSON.stringify({ summary: p.summary, flights: p.flights, hotel: p.hotel, costs: p.costs, notices: p.notices,
        days: p.days.map((d) => ({ day: d.dayNo, date: d.date, weather: d.weather?.summary, plan: d.activities.map((a) => `${a.start} ${a.name}`) })) });
}
async function askAssistant(history, plan, key, http) {
    const content = await (0, llm_1.askLlm)(http, key, `You are the assistant inside TripForge, a travel planning app. Today is ${(0, util_1.todayISO)()}. Answer any question briefly in plain text, in the user's language. For the user's trip use the data below. You have no web access: for live or recent facts (prices, timings, visa rules, news) say you cannot check them and name where to look. Never invent fares, seats or timings. You cannot book or change the trip: bookings are on the "Book" screen and changes use "request changes" on the trip screen.\nTRIP DATA: ${tripContext(plan).slice(0, 6000)}`, history.slice(-5));
    return { role: 'assistant', content: content || 'I could not get an answer. Please try again.' };
}
