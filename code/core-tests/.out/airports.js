"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isIata = exports.AIRPORTS = void 0;
exports.nearestAirports = nearestAirports;
const util_1 = require("./util");
// Built-in subset of airports (approximate coordinates). The traveller can always type any IATA code to override.
const A = (code, city, country, lat, lon) => ({ code, city, country, lat, lon });
exports.AIRPORTS = [
    A('DEL', 'Delhi', 'IN', 28.5562, 77.1), A('BOM', 'Mumbai', 'IN', 19.0896, 72.8656), A('BLR', 'Bengaluru', 'IN', 13.1986, 77.7066),
    A('HYD', 'Hyderabad', 'IN', 17.2403, 78.4294), A('MAA', 'Chennai', 'IN', 12.9941, 80.1709), A('CCU', 'Kolkata', 'IN', 22.6547, 88.4467),
    A('AMD', 'Ahmedabad', 'IN', 23.0772, 72.6347), A('PNQ', 'Pune', 'IN', 18.5821, 73.9197), A('GOI', 'Goa (Dabolim)', 'IN', 15.3808, 73.8314),
    A('GOX', 'Goa (Mopa)', 'IN', 15.7447, 73.8643), A('COK', 'Kochi', 'IN', 10.152, 76.4019), A('TRV', 'Thiruvananthapuram', 'IN', 8.4821, 76.9201),
    A('CJB', 'Coimbatore', 'IN', 11.03, 77.0434), A('IXM', 'Madurai', 'IN', 9.8345, 78.0934), A('TRZ', 'Tiruchirappalli', 'IN', 10.7654, 78.7097),
    A('VTZ', 'Visakhapatnam', 'IN', 17.7212, 83.2245), A('VGA', 'Vijayawada', 'IN', 16.5304, 80.7968), A('TIR', 'Tirupati', 'IN', 13.6325, 79.5433),
    A('RJA', 'Rajahmundry', 'IN', 17.1104, 81.8182), A('LKO', 'Lucknow', 'IN', 26.7606, 80.8893), A('VNS', 'Varanasi', 'IN', 25.4524, 82.8593),
    A('PAT', 'Patna', 'IN', 25.5913, 85.088), A('JAI', 'Jaipur', 'IN', 26.8242, 75.8122), A('UDR', 'Udaipur', 'IN', 24.6177, 73.8961),
    A('JDH', 'Jodhpur', 'IN', 26.2511, 73.0489), A('IDR', 'Indore', 'IN', 22.7218, 75.8011), A('BHO', 'Bhopal', 'IN', 23.2875, 77.3374),
    A('NAG', 'Nagpur', 'IN', 21.0922, 79.0472), A('RPR', 'Raipur', 'IN', 21.1804, 81.7388), A('BBI', 'Bhubaneswar', 'IN', 20.2444, 85.8178),
    A('GAU', 'Guwahati', 'IN', 26.1061, 91.5859), A('IXB', 'Bagdogra', 'IN', 26.6812, 88.3286), A('SXR', 'Srinagar', 'IN', 33.9871, 74.7742),
    A('IXL', 'Leh', 'IN', 34.1359, 77.5465), A('ATQ', 'Amritsar', 'IN', 31.7096, 74.7973), A('IXC', 'Chandigarh', 'IN', 30.6735, 76.7885),
    A('DED', 'Dehradun', 'IN', 30.1897, 78.1803), A('IXZ', 'Port Blair', 'IN', 11.6411, 92.7297), A('IXE', 'Mangaluru', 'IN', 12.9613, 74.8901),
    A('CCJ', 'Kozhikode', 'IN', 11.1368, 75.9553), A('IXR', 'Ranchi', 'IN', 23.3143, 85.3217), A('IMF', 'Imphal', 'IN', 24.76, 93.8967),
    A('AGR', 'Agra', 'IN', 27.1558, 77.961), A('HBX', 'Hubballi', 'IN', 15.3617, 75.0849), A('BDQ', 'Vadodara', 'IN', 22.3362, 73.2263),
    A('STV', 'Surat', 'IN', 21.1141, 72.7418), A('IXJ', 'Jammu', 'IN', 32.6891, 74.8374), A('KNU', 'Kanpur', 'IN', 26.4414, 80.3649),
    A('DXB', 'Dubai', 'AE', 25.2532, 55.3657), A('AUH', 'Abu Dhabi', 'AE', 24.433, 54.6511), A('DOH', 'Doha', 'QA', 25.2731, 51.6081),
    A('SIN', 'Singapore', 'SG', 1.3644, 103.9915), A('BKK', 'Bangkok', 'TH', 13.69, 100.7501), A('HKT', 'Phuket', 'TH', 8.1132, 98.3169),
    A('KUL', 'Kuala Lumpur', 'MY', 2.7456, 101.7099), A('DPS', 'Bali', 'ID', -8.7482, 115.167), A('CMB', 'Colombo', 'LK', 7.1808, 79.8841),
    A('KTM', 'Kathmandu', 'NP', 27.6966, 85.3591), A('MLE', 'Male', 'MV', 4.1918, 73.529), A('HKG', 'Hong Kong', 'HK', 22.308, 113.9185),
    A('ICN', 'Seoul', 'KR', 37.4602, 126.4407), A('HND', 'Tokyo (Haneda)', 'JP', 35.5494, 139.7798), A('NRT', 'Tokyo (Narita)', 'JP', 35.772, 140.3929),
    A('SYD', 'Sydney', 'AU', -33.9399, 151.1753), A('LHR', 'London', 'GB', 51.47, -0.4543), A('CDG', 'Paris', 'FR', 49.0097, 2.5479),
    A('FRA', 'Frankfurt', 'DE', 50.0379, 8.5622), A('AMS', 'Amsterdam', 'NL', 52.3105, 4.7683), A('IST', 'Istanbul', 'TR', 41.2753, 28.7519),
    A('ZRH', 'Zurich', 'CH', 47.4647, 8.5492), A('FCO', 'Rome', 'IT', 41.8003, 12.2389), A('BCN', 'Barcelona', 'ES', 41.2974, 2.0833),
    A('MAD', 'Madrid', 'ES', 40.4983, -3.5676), A('JFK', 'New York', 'US', 40.6413, -73.7781), A('SFO', 'San Francisco', 'US', 37.6213, -122.379),
    A('LAX', 'Los Angeles', 'US', 33.9416, -118.4085),
];
/** Nearest airports to a coordinate, closest first (within maxKm). */
function nearestAirports(lat, lon, maxKm = 250, n = 3) {
    return exports.AIRPORTS.map((a) => ({ ...a, km: (0, util_1.haversineKm)(lat, lon, a.lat, a.lon) })).filter((a) => a.km <= maxKm).sort((a, b) => a.km - b.km).slice(0, n);
}
const isIata = (s) => !!s && /^[A-Za-z]{3}$/.test(s.trim());
exports.isIata = isIata;
