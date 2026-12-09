# powpow ❄

Plan ski trips with your crew: spot the storm, vote on dates, destination and lodging, and keep travel, bookings and money in one shared place.

## What's in v1

- **Powder radar** (`/`): 16-day snowfall outlook for every Mountain Collective destination plus Mt. Bachelor (Bend), Vail, Breckenridge, Arapahoe Basin and Loveland. Filter by pass, sort by last 72 h / next 72 h / next 7 days.
- **Resort pages** (`/resorts/<id>`): daily snowfall, temps, wind and freezing level (with rain-risk flag), the official NWS point forecast and NWS snowfall for US resorts, and measured snow depth / SWE from the nearest SNOTEL station.
- **Trips** (`/t/<invite code>`): no accounts. Share the invite link, everyone picks their name, and everyone can edit.
  - **Plan**: snow outlook for the trip's candidate resorts, one-click go/no-go poll, "needs attention" list (free-cancellation deadlines, polls you haven't voted on, missing arrivals, money you owe), shared notes.
  - **Polls**: dates, destination (each option shows its live 7-day snow), lodging (price, ≈per-person cost, beds, link, notes), go/no-go, or free-form. Approval voting with names shown.
  - **Bookings**: refundable holds vs confirmed vs cancelled, with free-cancellation countdowns, confirmation numbers, and "split cost" to put a booking on the ledger.
  - **Travel**: staggered arrivals grouped by day, airport/hub, flight notes, carpools with seats, and who still needs a ride.
  - **Crew & gear**: pass per person and pass coverage per candidate resort, bring vs rent skis, gear notes.
  - **Money**: expenses split across any subset, live balances, fewest-transfers settle-up, and "mark paid".

Features were prioritized from how ski trips actually get planned: powder forecasts kick trips off on short notice, refundable holds get cancelled, one person fronts the money, arrivals are staggered, and plans are scattered.

## Weather data (all real, all public)

| Source | Used for | Coverage | Key? |
|---|---|---|---|
| [Open-Meteo](https://open-meteo.com/en/docs) forecast API | daily snowfall, temps, wind, freezing level, weather code, downscaled to mid-mountain elevation | global | no |
| [NWS api.weather.gov](https://www.weather.gov/documentation/services-web-api) | official point forecast text + gridpoint snowfall | US | no (needs a User-Agent) |
| [NRCS SNOTEL / AWDB REST API](https://wcc.sc.egov.usda.gov/awdbRestApi/swagger-ui/index.html) | measured snow depth, SWE, air temp from the nearest station within 40 km | western US | no |

There is no mock or fallback weather. If a source is down the page says so and shows nothing in its place. Responses are cached by Next.js (forecasts 30 min, SNOTEL 1 h, NWS points and SNOTEL station lists 24 h).

Check all three live sources from your machine:

```bash
npm run check:weather                 # sample of resorts
npm run check:weather -- vail alta    # specific resort ids (see src/lib/resorts.ts)
```

## What's open (lift & terrain status)

Each resort's own published status, cached in Firestore (`resortStatus/{id}`) and refreshed at most hourly (feeds) or every 3 hours (Gemini):

- **Structured feeds, read directly:** Vail and Breckenridge embed `FR.TerrainStatusFeed` on their terrain page (every lift and trail). Beginner carpets don't count as lifts.
- **Gemini reads the resort's page:** for resorts listed in `src/lib/status/sources.ts` (including POWDR's plain-text reports for Mt. Bachelor and Snowbird). Numbers Gemini returns are sanity-checked; anything not stated stays blank.
- **Gemini + Google Search:** for resorts whose page is blocked or only renders in the browser. Sources are shown.

Gemini needs `GEMINI_API_KEY` (an App Hosting secret; optional `GEMINI_MODEL`). Without it, only the feed resorts show numbers and the rest link to their report. Pages render the cached reading; the browser then calls `POST /api/status` to refresh stale ones. Check live with `npm run check:status -- vail alta`.

Resort pages also show **where** it's open: open runs per area and per difficulty, a run map (open runs in their difficulty color, lifts in rust when running) and a "season so far" chart of % open by day.

- The run map draws OpenStreetMap geometry (via OpenSkiMap, ODbL) from `src/data/terrain/<id>.json`, built with `npm run fetch:terrain -- vail breckenridge`, and matches the resort's run names to it (`src/lib/status/match.ts`). Runs it can't place are listed under the map.
- Each successful read saves one reading per resort per day to `resortStatusHistory/{id}/days/{date}`. The **Daily resort status** GitHub Action asks the live site to refresh every resort each morning so the chart has no gaps.

The trip page turns this into a "likely open on your dates" chip: season dates first, today's terrain for trips within 10 days, and for trips further out it says what's open now instead of guessing a number.

## Running it

```bash
npm install
npm run dev:emulator   # Next.js on http://localhost:3000 against a local Firestore emulator (needs Java 11+)
npm test               # starts the Firestore emulator and runs all tests
npm run test:unit      # tests that don't need the emulator
```

Configuration (all optional):

- `POWPOW_USER_AGENT`: User-Agent sent to NWS/SNOTEL/Open-Meteo. NWS asks for one that identifies the app.
- `OPEN_METEO_API_KEY`: optional [commercial Open-Meteo key](https://open-meteo.com/en/pricing). The free API allows 10,000 calls a day per IP; shared cloud IPs can run out (you'll see "HTTP 429 (rate limited)"), and a key switches to `customer-api.open-meteo.com`. On App Hosting, store it as a secret (see `apphosting.yaml`), never in the repo.
- `NODE_USE_ENV_PROXY=1`: only needed where outbound HTTPS must go through `HTTPS_PROXY` (for example Claude Code cloud sessions). Node's built-in `fetch` ignores proxy variables without it.

## Stack

Next.js 15 (App Router, server actions) · TypeScript · Tailwind CSS 4 · Cloud Firestore via the Firebase Admin SDK · Vitest + Firestore emulator.

## Deploying (Firebase App Hosting)

App Hosting builds and runs the Next.js server on Google Cloud and redeploys on every push to the live branch. It needs the Blaze (pay-as-you-go) plan; a small group's traffic should stay within the free usage tiers.

1. In the [Firebase console](https://console.firebase.google.com), create a project and upgrade it to **Blaze**. Set a budget alert while you're there.
2. **Build → Firestore Database → Create database**, production mode, a US location.
3. **Firestore → Rules**: paste `firestore.rules` from this repo and publish (or `npx firebase deploy --only firestore:rules`).
4. **Build → App Hosting → Get started**: connect GitHub, pick `preischer/powpow`, root directory `/`, live branch `main`. The first rollout starts automatically.
5. Optional: `npx firebase apphosting:secrets:set open-meteo-api-key` and uncomment the block in `apphosting.yaml`.

App Hosting's service account can already read and write Firestore in the same project, so no keys or service-account files are needed anywhere.

## Security model

- **Invite links are the keys.** A trip is reached only through its 20-character invite code; anyone with the link can join and edit. Don't put anything sensitive in shared notes.
- **The browser never talks to Firestore.** All reads and writes go through the Next.js server, which checks the invite code and who you are first. `firestore.rules` refuses every direct client request.
- **Content-Security-Policy** (per-request nonce): only the site's own scripts run, nothing can frame it, forms only post back to it. Trip pages are `noindex` and `no-store`.
- **User input:** React escapes everything rendered; links must be http(s); pasted listing links are fetched server-side only for public addresses (no private IPs or odd ports), with a size and time limit.
- **No secrets in the repo.** Keys live in App Hosting secrets (Cloud Secret Manager).
- If you give an AI tool or another computer access to the Firebase CLI, run `npx firebase logout` there afterwards, or remove "Firebase CLI" at https://myaccount.google.com/permissions.
