// A fake internet: answers the same URLs the app calls, with responses shaped like the real services.
// (Shapes were written from the services' documentation. Run the in-app "Test data sources" button against the REAL services too.)
const C = { lat: 15.4909, lon: 73.8278 }; // Goa
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const addDays = (d, n) => iso(Date.parse(d + 'T00:00:00Z') + n * 86400000);
const range = (a, b) => { const o = []; for (let d = a; d <= b; d = addDays(d, 1)) o.push(d); return o; };
const q = (url) => Object.fromEntries((url.split('?')[1] || '').split('&').filter(Boolean).map((kv) => kv.split('=').map(decodeURIComponent)));

function overpassElements(body) {
  const mk = (type, id, name, dx, dy, tags) => ({ type, id, lat: C.lat + dx, lon: C.lon + dy, tags: { name, ...tags } });
  let els = [];
  const add = (cond, arr) => { if (body.includes(cond)) els.push(...arr); };
  add('"natural"="beach"', [0, 1, 2, 3, 4].map((i) => mk('node', 100 + i, `Beach ${i}`, 0.02 * i, 0.01 * i, { natural: 'beach', ...(i === 0 ? { wikidata: 'Q1', wikipedia: 'en:Beach' } : {}) })));
  add('restaurant', [0, 1, 2, 3, 4, 5].map((i) => mk('node', 200 + i, `Restaurant ${i}`, 0.01 * i, -0.01 * i, { amenity: 'restaurant', opening_hours: 'Mo-Su 10:00-22:00' })));
  add('"historic"', [0, 1, 2, 3, 4].map((i) => mk('way', 300 + i, `Old Fort ${i}`, -0.02 * i, 0.015 * i, { historic: 'fort', ...(i % 2 ? { fee: 'yes' } : { fee: 'no' }) })).map((e) => ({ type: e.type, id: e.id, center: { lat: e.lat, lon: e.lon }, tags: e.tags })));
  add('museum', [0, 1, 2, 3].map((i) => mk('node', 400 + i, `Museum ${i}`, 0.005 * i, 0.02 * i, { tourism: 'museum', fee: 'yes' })));
  add('"shop"="mall"', [0, 1].map((i) => mk('node', 500 + i, `Mall ${i}`, 0.03 * i, 0.03 * i, { shop: 'mall' })));
  add('"leisure"~', [0, 1, 2].map((i) => mk('node', 600 + i, `Park ${i}`, -0.01 * i, -0.02 * i, { leisure: 'park' })));
  add('place_of_worship', [0, 1, 2].map((i) => mk('node', 700 + i, `Temple ${i}`, 0.012 * i, 0.012 * i, { amenity: 'place_of_worship', religion: 'hindu' })));
  add('"tourism"="attraction"', [0, 1, 2].map((i) => mk('node', 800 + i, `Attraction ${i}`, 0.01 * i, 0.004 * i, { tourism: 'attraction' })));
  return els;
}

function flightGroups(dep, arr, date, variant) {
  const g = (hh, mm, dur, price, no, air, over) => {
    const t0 = Date.parse(`${date}T${hh}:${mm}:00Z`), t1 = t0 + dur * 60000;
    const f = (t) => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
    return { flights: [{ departure_airport: { id: dep, time: f(t0) }, arrival_airport: { id: arr, time: f(t1) }, airline: air, flight_number: no }], total_duration: dur, price, type: 'One way' };
  };
  return {
    best_flights: [g('09', '30', 125, 5200, '6E 201', 'IndiGo'), g('06', '10', 130, 4600, 'AI 505', 'Air India')],
    other_flights: [g('23', '40', 120, 3100, 'SG 99', 'SpiceJet'), g('17', '05', 128, 5600, 'UK 811', 'Vistara'), g('20', '25', 132, 5000, 'QP 1303', 'Akasa Air'), g('13', '15', 135, 4800, '6E 777', 'IndiGo')],
  };
}

// long-haul style answers: a cheap 2-stop 31 h journey, a slightly dearer direct one, and a 1-stop one
function longHaul(dep, arr, date) {
  const seg = (a, b, t0, mins, no, air) => ({ departure_airport: { id: a, time: t0 }, arrival_airport: { id: b, time: new Date(Date.parse(t0.replace(' ', 'T') + ':00Z') + mins * 60000).toISOString().slice(0, 16).replace('T', ' ') }, airline: air, flight_number: no });
  const d = (hh) => `${date} ${hh}`;
  const cheap = [seg(dep, 'DEL', d('05:30'), 150, 'AI 100', 'Air India'), seg('DEL', 'SGN', d('12:00'), 360, 'VN 335', 'Vietnam Airlines'), seg('SGN', arr, d('23:00'), 330, 'VN 985', 'Vietnam Airlines')];
  const direct = [seg(dep, arr, d('09:00'), 480, 'JL 400', 'JAL')];
  const one = [seg(dep, 'DEL', d('06:00'), 150, 'AI 300', 'Air India'), seg('DEL', arr, d('11:00'), 470, 'AI 357', 'Air India')];
  return { best_flights: [{ flights: direct, total_duration: 480, price: 60000 }], other_flights: [{ flights: cheap, total_duration: 1860, price: 50000 }, { flights: one, total_duration: 700, price: 55000 }] };
}

function makeFetch(opts = {}) {
  const calls = [];
  const o = { rainDates: [], failOverpassFirst: false, failOverpassAll: false, wikiFail: false, farHotels: false, longHaulFlights: false, serpError: null, noFlights: false, fxFail: false, ...opts };
  let overpassHits = 0;
  async function fetch(url, init = {}) {
    calls.push({ url, method: init.method || 'GET' });
    const host = /^https?:\/\/([^/?#]+)/.exec(url)[1];
    const ok = (data) => ({ ok: true, status: 200, text: async () => JSON.stringify(data) });
    const fail = (status, msg = 'err') => ({ ok: false, status, text: async () => msg });
    if (host === 'geocoding-api.open-meteo.com') {
      const name = q(url).name;
      return ok({ results: [{ name, latitude: name.toLowerCase() === 'hyderabad' ? 17.385 : C.lat, longitude: name.toLowerCase() === 'hyderabad' ? 78.4867 : C.lon, country: 'India', country_code: 'IN', admin1: name === 'Goa' ? 'Goa' : 'Telangana' }] });
    }
    if (host === 'api.open-meteo.com') {
      const p = q(url), dates = range(p.start_date, p.end_date);
      return ok({ daily: { time: dates, weather_code: dates.map((d) => (o.rainDates.includes(d) ? 63 : 1)), temperature_2m_max: dates.map(() => 31), temperature_2m_min: dates.map(() => 23), precipitation_probability_max: dates.map((d) => (o.rainDates.includes(d) ? 90 : 10)) } });
    }
    if (host === 'archive-api.open-meteo.com') {
      const p = q(url), dates = range(p.start_date, p.end_date);
      return ok({ daily: { time: dates, temperature_2m_max: dates.map(() => 30), temperature_2m_min: dates.map(() => 22), precipitation_sum: dates.map(() => 0) } });
    }
    if (host.includes('overpass')) {
      overpassHits++;
      if (o.failOverpassAll) return fail(504, 'timeout');
      if (o.failOverpassFirst && host === 'overpass-api.de') return fail(504, 'busy');
      const body = decodeURIComponent((init.body || '').replace(/^data=/, ''));
      return ok({ elements: overpassElements(body) });
    }
    if (host === 'serpapi.com' && url.includes('account.json')) return ok({ plan_name: 'Free Plan', searches_per_month: 250, total_searches_left: 240, this_month_usage: 10 });
    if (host === 'serpapi.com') {
      const p = q(url);
      if (o.serpError) return ok({ error: o.serpError });
      if (p.engine === 'google_flights') {
        if (o.noFlights) return ok({ error: "Google Flights hasn't returned any results for this query." });
        return ok({ ...(o.longHaulFlights ? longHaul(p.departure_id, p.arrival_id, p.outbound_date) : flightGroups(p.departure_id, p.arrival_id, p.outbound_date)), search_metadata: { google_flights_url: 'https://www.google.com/travel/flights' } });
      }
      if (p.engine === 'google_hotels') {
        const mk = (i, name, night, rating) => ({ name, property_token: `tok${i}`, overall_rating: rating, extracted_hotel_class: 3, gps_coordinates: { latitude: C.lat + 0.01 * i, longitude: C.lon + 0.01 * i }, rate_per_night: { extracted_lowest: night }, total_rate: { extracted_lowest: night * 2 }, link: 'https://example.com/h' + i });
        if (o.farHotels) return ok({ properties: [{ name: 'Far Away Hostel', property_token: 'far1', overall_rating: 4.9, extracted_hotel_class: 1, gps_coordinates: { latitude: C.lat + 3, longitude: C.lon + 3 }, rate_per_night: { extracted_lowest: 1500 }, total_rate: { extracted_lowest: 3000 } }] });
        return ok({ properties: [{ name: 'Backpackers Hostel Goa', property_token: 'hs1', overall_rating: 4.7, extracted_hotel_class: 1, gps_coordinates: { latitude: C.lat, longitude: C.lon }, rate_per_night: { extracted_lowest: 900 }, total_rate: { extracted_lowest: 1800 } }, mk(1, 'Sea View Resort', 9000, 4.6), mk(2, 'City Comfort Inn', 3500, 4.1), mk(3, 'Palm Residency', 5200, 4.4), mk(4, 'Budget Nest', 1800, 3.6), { name: 'No Price Hotel' }] });
      }
    }
    if (host === 'en.wikipedia.org') {
      if (o.wikiFail) return fail(503, 'wiki down');
      const t = ['Fort Aguada', 'Basilica of Bom Jesus', 'Dudhsagar Falls', 'Miramar Beach', 'Se Cathedral', 'Chapora Fort', 'Panaji Railway Station', 'Goa University'];
      return ok({ query: { geosearch: t.map((title, i) => ({ pageid: 9000 + i, title, lat: C.lat + 0.01 * i, lon: C.lon - 0.01 * i })) } });
    }
    if (host === 'open.er-api.com') return o.fxFail ? fail(500) : ok({ result: 'success', time_last_update_utc: 'today', rates: { INR: 1, USD: 0.0115, EUR: 0.0099, GBP: 0.0086 } });
    return fail(404, 'unrouted ' + url);
  }
  fetch.calls = calls; fetch.overpassHits = () => overpassHits;
  return fetch;
}
module.exports = { makeFetch, C, addDays, iso };
