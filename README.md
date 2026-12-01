# my-trip-log

Two things live here:

- **The planner app** (`src/`): day-by-day itinerary, map with routes, budget
  tracking, and booking import. It runs in the browser and stores data on
  your device, with no account and no server.
- **Markdown trip logs** (`trips/`): one folder per trip. The plan goes in
  before departure; the log is filled in on the road.

This repo is public. Keep bookings and family details out of git; the app
keeps its data and API keys in the browser, never in the repo.

## Trip logs

```text
trips/
  YYYY-MM-slug/
    README.md   # plan, bookings (no secrets), daily log
```

- [Cologne, 2–5 Dec 2026](trips/2026-12-cologne/)

## The app

### Run it

```bash
npm install
npm run dev
```

Other commands: `npm run build` (output in `dist/`, deployable to any static
host), `npm test`, `npm run typecheck`.

### How it fits together

```
src/
  db.ts                   IndexedDB (Dexie): trips, stops, expenses, settings
  types.ts                Data model
  lib/
    places/               Place search providers behind one interface
      photon.ts             OpenStreetMap via Photon (default, no key)
      google.ts             Google Places API (New), enabled in Settings
    routing.ts            Driving routes from the public OSRM server
    importReservation.ts  Reads pasted confirmations with the Claude API
    backup.ts             Export / import with last-write-wins merge
  components/             Map, day list, budget, dialogs
  pages/                  Trip list, trip view, settings
```

### Settings

All settings are stored in the browser and never exported.

| Setting | What it does |
|---|---|
| Place search | OpenStreetMap by default. Choose Google Places and paste a Google Maps Platform key to switch. With no key, search stays on OpenStreetMap. |
| Anthropic API key | Enables **Import booking**: paste a confirmation email and it becomes itinerary items, with prices optionally logged as expenses. |
| Backup | Export a JSON file and import it on another device. Import merges: for each item, the most recent edit wins, and deletions carry over. |

### External services

| Service | Used for | Key |
|---|---|---|
| OpenFreeMap | Map tiles | None |
| Photon (komoot) | Place search | None |
| OSRM demo server | Driving times and route lines | None |
| Google Places | Optional place search | Yours |
| Anthropic API | Optional booking import | Yours |

The free services are community-run with fair-use limits, which is fine for
one person's planning. If the router is unreachable, the app falls back to
dashed straight lines and an estimated time.

### Not built yet

- Automatic sync between devices. Records already carry `updatedAt` and
  delete tombstones, so a sync backend can reuse the backup merge.
- Walking and transit times (the free router is driving-only).
- Currency conversion: expenses are entered in the trip's currency.
