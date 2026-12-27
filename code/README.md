# TripForge Mobile: multi-agent trip planner with real, live, free data

A React Native (Expo) app for Android and iPhone. Everything runs **on the phone**: no server to host, no database to set up, no cost.
You type a trip; a team of agents (flights, hotel, weather, places, itinerary, budget) fetches **real data** through tool calls,
a conflict resolver fixes clashes, a verifier checks every fact came from a data source, and you approve or change the plan.

## 1. What data is real (read this once)

| What | Source | Cost | Key needed? | Real-time? |
|---|---|---|---|---|
| Place search (cities) | Open-Meteo geocoding | Free | No | Yes |
| Weather | Open-Meteo | Free (non-commercial) | No | Live forecast up to 16 days. Later dates use "typical weather" from the last 3 years, labelled as such |
| Places, restaurants, museums, beaches | OpenStreetMap via Overpass API | Free | No | Live map data (no star ratings: it ranks by how well documented a place is) |
| Maps | OpenStreetMap tiles + Leaflet | Free | No | Yes |
| Exchange rates | open.er-api.com | Free | No | Daily |
| **Flights** | Google Flights via **SerpApi** | Free plan: **250 searches/month** | **Yes (free key)** | Yes (SerpApi may serve results up to about an hour old) |
| **Hotels** | Google Hotels via **SerpApi** | Same 250 searches | **Yes (same key)** | Yes |
| Food, entry fees, local transport | Built-in estimates | n/a | No | **Estimates**, labelled in the app |

* **There is no demo or fake data in this app.** If a source is missing, the app says so and leaves it out of the total (or uses prices you type in).
* Amadeus Self-Service (named in the old proposal) was shut down on 17 July 2026. This app does not use it.
* One plan uses about **3 SerpApi searches** (flights out, flights back, hotels), so about 80 plans per month. Results are cached on the phone.
* Real fares can still differ from the airline's own website. Always confirm before paying. The app never books anything.

## 2. What you need (all free)

1. A computer (Windows, Mac or Linux) with **Node.js LTS**: download from nodejs.org, then check with `node --version` (18 or newer).
2. A phone with the **Expo Go** app (Play Store / App Store). Phone and computer must be on the **same Wi-Fi** (or use the tunnel option in section 5).
3. A free **SerpApi** account for flights and hotels (section 4). Optional: without it you still get places, weather and costs, and can type your own flight and hotel prices.

## 3. Create the app (one command)

First open **Expo Go** on your phone and note which **SDK version** it supports. Expo Go in the app stores can lag behind the newest SDK, and a mismatch is the most common problem.

Unzip this folder, open a terminal inside it, then:

```bash
# Mac / Linux
./setup.sh            # newest SDK
./setup.sh 54         # or the SDK number your Expo Go supports

# Windows PowerShell   (if blocked: Set-ExecutionPolicy -Scope Process Bypass)
.\setup.ps1
.\setup.ps1 54
```
It creates `tripforge-app/`, installs the 3 libraries with versions matched to your SDK (`react-native-webview`, `@react-native-async-storage/async-storage`, `expo-secure-store`), and copies the TripForge code in.

Prefer to do it by hand? `npx create-expo-app@latest tripforge-app --template blank-typescript`, then inside it
`npx expo install react-native-webview @react-native-async-storage/async-storage expo-secure-store`, copy `app-files/src` to `src` and `app-files/App.tsx` over `App.tsx`.

## 4. Get the free SerpApi key (5 minutes)

1. Go to serpapi.com, choose **Sign up**, create the free account (no card needed), verify the email (and phone if asked).
2. Open serpapi.com/manage-api-key and copy the key. (The app also has buttons that open both pages.)
3. You paste it into the app in the next section. It is stored encrypted on your phone and is only ever sent to serpapi.com.

## 5. Run it on your phone

```bash
cd tripforge-app
npx expo start
```
Scan the QR code with Expo Go (Android) or the Camera app (iPhone). The first load takes a minute.
If the phone cannot connect: `npx expo start --tunnel` (works across networks, answer yes to installing the helper), or use your phone's hotspot for the computer.

**First-run checklist (do this, it prevents most problems)**
1. Open **Settings** in the app. Paste your SerpApi key, tap **Save and check key**. You should see how many searches you have left.
2. Tap **Test free data sources**. Every line should say PASS. If one fails, it tells you what to do.
3. Tap **Also test flights and hotels** (uses 2 searches). Both should PASS.
4. Go back, plan a trip within the next 2 weeks first (so you see a real forecast).

## 6. Using the app

1. Type a destination and **tap the match** in the list (this avoids wrong places with the same name). Add your starting city for flights (small towns are matched to the nearest airport, for example Guntur to Vijayawada; use Advanced options to type an airport code yourself).
2. Set dates with the + and - buttons, travellers, budget, currency, food style and interests. Tap **Plan my trip**.
3. Watch the agents work live (10 to 40 seconds). You then get flights, hotel, a day-by-day plan with a map, a cost breakdown, and notes explaining anything uncertain.
4. **Approve plan** saves it as approved. **Request changes** understands phrases like: `cheaper hotel`, `add shopping`, `keep it indoor`, `no beaches`, `budget to 50000`. **Refresh** re-fetches live prices and weather. **Share** sends the itinerary as text.
5. Every plan is saved automatically under **Saved**.

## 7. How this matches your project report

| Report idea | Where it is |
|---|---|
| Orchestrator agent, specialised agents | `app-files/src/core/orchestrator.ts`, `agents.ts`, `itinerary.ts`, `budget.ts` |
| Shared memory | `SharedMemory` in `core/context.ts` |
| MCP tool layer | `core/tools.ts`: each data source is a tool with a name, description and JSON-Schema input, called through `core/gateway.ts` (cache, retry, logging). On the phone this is an in-app tool layer with the same contract as MCP |
| Real MCP protocol | `mcp-server/`: serves the **same tools** over MCP (stdio) for Claude Desktop or the MCP Inspector. Optional, and untested here (see section 9) |
| Conflict resolution, re-check | `core/conflicts.ts` (flight timing, rainy days, over budget); `verifier.ts` fact-checks every price, hotel, place and forecast against the logged tool results |
| Approval step, live progress | `TripScreen`, `ProgressScreen` |
| Evaluation (accuracy, latency, hallucination rate) | `core-tests/` tests, plus `plan.verification`, `plan.toolCalls`, `plan.latencyS` in every plan |

**Update your report and slides:** replace Amadeus with Google Flights/Hotels via SerpApi, Open-Meteo, OpenStreetMap (Overpass) and the free exchange-rate API; the platform is Expo React Native, not React web; there is no backend server.

## 8. Tests you can run (no phone needed)

```bash
cd core-tests
npm install            # installs TypeScript once
npm test               # compiles the engine and runs 19 tests against a fake internet
```
The tests cover: full plan, valid schedule, flight clash fixes, rainy days, budget cuts and impossible budgets, no-key behaviour, Overpass failover, SerpApi errors, caching, exchange-rate fallback, validation, retries, feedback rules and the Settings self-test.

## 9. What was and was NOT verified

* **Verified here:** all engine logic (19 tests pass), strict TypeScript compile of the engine, TypeScript check of all app screens against stand-in React Native types, and import/export checks of every app file.
* **NOT verified (no internet or phone was available):** the real services' responses (the test fixtures follow their documentation, so a field name may differ), the app on a real device, Expo setup on your machine, and the optional MCP server. This is why the app has the **Test data sources** button: it checks the real services from your phone and names the exact failure. If something fails, send me the PASS/FAIL text and the first error line.
* Hotel and flight parsing is written defensively (it skips malformed entries instead of crashing).

## 10. Problems and fixes

| Symptom | Fix |
|---|---|
| "Project is incompatible with this version of Expo Go" | SDK mismatch. Open Expo Go, see its SDK, delete `tripforge-app`, run `setup.sh <that number>` |
| QR scan opens nothing / times out | Same Wi-Fi? College or office Wi-Fi often blocks it: use `npx expo start --tunnel` or your phone hotspot |
| "Network request failed" or empty places | Phone offline, VPN, ad blocker or school proxy. Run Settings > Test free data sources |
| Places missing or "service busy" | Overpass is a free shared service. Wait a minute and tap Refresh. The app already retries and switches mirrors |
| Few places in a small town | Choose the nearest larger city as destination, or add more interests |
| "Invalid API key" | Copy the key again from serpapi.com/manage-api-key (no spaces) |
| Searches used up | The free plan resets monthly. The app still works without flights and hotels, and cached results are reused |
| Flights: 0 offers | Check dates (not in the past, not more than about 11 months ahead), or type airport codes in Advanced options |
| Weather says "typical" | The trip is more than 16 days away: no real forecast exists yet. The app labels it |
| Map is blank | Needs internet for tiles. Pull to reopen the screen. Tiles come from OpenStreetMap |
| `setup.ps1` is blocked on Windows | `Set-ExecutionPolicy -Scope Process Bypass` then run it again |
| Red error screen after editing code | `npx expo start -c` (clears the cache) |
| Web preview (`w`) shows errors | The app is for phones. Maps, secure storage and some APIs do not work in a browser |

## 11. Fair-use rules (because it is free)

* **Open-Meteo:** free for non-commercial use (under 10,000 calls a day). If you ever sell the app or show ads, you need their paid plan. Credit: Open-Meteo.com (CC BY 4.0).
* **OpenStreetMap / Overpass / tiles:** free with attribution (shown in the app). The app spaces its requests and caches results. Do not build a big public app on the free shared servers.
* **SerpApi:** free plan limits apply (check serpapi.com/pricing, plans can change). Google Flights/Hotels data is used through SerpApi's terms.
* The app is a planning aid. It does not book anything, and costs marked "estimate" are rough.

## 12. Optional: an installable APK (no Expo Go)

When you want to give friends an app file: install EAS (`npm i -g eas-cli`), `eas login`, `eas build -p android --profile preview`. Expo's free plan has a limited number of cloud builds per month (check expo.dev/pricing). iPhone builds need an Apple developer account, so Expo Go is the practical route for iOS.
