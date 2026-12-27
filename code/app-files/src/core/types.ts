// Shared types for the TripForge engine (pure TypeScript: no React Native imports, so it also runs under Node for tests).

export interface GeoPlace { name: string; lat: number; lon: number; country?: string; countryCode?: string; admin?: string; isCountry?: boolean }

export type FoodStyle = 'budget' | 'standard' | 'premium';

export interface TripRequest {
  origin?: GeoPlace;
  originAirport?: string;          // optional IATA override, e.g. "HYD"
  destination: GeoPlace;
  destinationAirport?: string;     // optional IATA override, e.g. "GOI"
  startDate: string;               // YYYY-MM-DD
  endDate: string;                 // YYYY-MM-DD
  travellers: number;
  budget: number;                  // in `currency`
  currency: string;
  interests: string[];
  foodStyle: FoodStyle;
  manualFlightCost?: number;       // total for all travellers, both ways (used when no SerpApi key)
  manualHotelPerNight?: number;    // total per night (used when no SerpApi key)
  hotelCapFactor?: number;         // < 1 = cheaper hotel (set by "request changes")
  avoidOutdoor?: boolean;
}

export interface Settings { serpApiKey?: string }

export interface Place {
  id: string; name: string; lat: number; lon: number;
  category: string; interest: string; indoor: boolean; durationMin: number;
  score: number; fee: 'free' | 'paid' | 'unknown'; costInr: number; // per person, INR estimate
  openingHours?: string; website?: string; mapLink: string; osmUrl: string;
}

export interface FlightOffer {
  id: string; signature: string; airline: string; flightNumbers: string;
  origin: string; destination: string; departTime: string; arriveTime: string; // ISO local "YYYY-MM-DDTHH:MM:00"
  durationMin: number; stops: number; pricePerPerson: number; currency: string; bookingLink?: string;
}

export interface HotelOffer {
  id: string; name: string; rating?: number; stars?: number; lat?: number; lon?: number;
  perNight: number; total: number; perRoomTotal: number; currency: string; link?: string; rooms: number; adultsPerRoom: number;
}

export interface WeatherDay { date: string; summary: string; tempMax: number | null; tempMin: number | null; precipProb: number | null; rainy: boolean; kind: 'forecast' | 'typical' | 'none' }

export interface Activity {
  placeId: string | null; name: string; category: string; interest: string; lat: number; lon: number;
  start: string; end: string; mapLink: string; indoor: boolean; estCost: number; rainRisk: boolean;
  generic: boolean; travelKm: number; openingHours?: string;
}
export interface DayPlan { dayNo: number; date: string; weather: WeatherDay | null; activities: Activity[]; distanceKm: number; tip: string }

export interface Costs {
  flights: number | null; hotel: number | null; food: number; activities: number; transport: number;
  total: number; budget: number; currency: string; withinBudget: boolean; shortfall: number;
  missing: string[];               // cost parts that are NOT included (e.g. "flights")
}

export interface ToolLogEntry {
  callId: string; agent: string; tool: string; args: any; status: 'ok' | 'error'; error?: string;
  cacheHit: boolean; ageMs: number; latencyMs: number; ts: number; result?: any;
}

export interface Resolution { conflict: string; action: string; resolved: boolean; totalBefore?: number; totalAfter?: number }

export interface Plan {
  planId: string; createdAt: number; request: TripRequest;
  summary: { destination: string; origin?: string; days: number; nights: number; travellers: number; currency: string; budget: number };
  flights: { outbound: FlightOffer | null; return: FlightOffer | null } | null;
  hotel: HotelOffer | null;
  days: DayPlan[]; costs: Costs; conflicts: { type: string; detail: string }[]; resolutions: Resolution[];
  verification: { factsChecked: number; factsSupported: number; unsupported: string[]; hallucinationRate: number; arithmeticOk: boolean };
  dataSources: Record<string, string>; notices: string[];
  toolCalls: { count: number; cacheHits: number; errors: number; avgLatencyMs: number };
  latencyS: number;
  mapPoints: { day: number; n: number; name: string; lat: number; lon: number; link: string }[];
}

export interface PlanEvent { ts: number; type: string; agent: string; message: string; data?: any }
export type EmitFn = (ev: PlanEvent) => void;
