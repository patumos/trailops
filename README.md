# TrailOps

An offline-first trail and off-road companion app. Records GPS tracks, waypoints, and journal entries — all stored locally in SQLite with no network dependency.

## Get started

```bash
npm install
npm run start        # start Expo dev server (press a/i for Android/iOS)
npm run android      # build and run on Android emulator/device
npm run ios          # build and run on iOS simulator/device
npm run web          # run in browser
npm run lint         # run ESLint
```

## Environment

```
EXPO_PUBLIC_MAP_STYLE_URL=https://...   # MapLibre-compatible style URL (required for map features)
```

Map features are disabled on web and when this variable is unset.

## Data setup

### Places data (offline search)

Place search reads from `assets/data/places.json`. Generate it from a GeoJSON source:

```bash
npm run prepare:places -- --input places.geojson --min-pop 5000
```

`assets/data/places.sample.json` is used as a fallback when `places.json` is absent.

## Architecture

### Core features

- **Trip tracking** — create trips, record GPS breadcrumbs, end trips with auto-calculated distance
- **Waypoints** — drop POIs (trailhead, camp, water, hazard, summit, viewpoint, parking) at your current GPS position
- **Journal** — free-text notes tied to the active trip
- **Export / Import** — ZIP bundle of all data including the event log and optionally media
- **Offline-first** — all data lives in local SQLite; no network required

### Data model

| Table | Notes |
|---|---|
| `entities_trip` | Top-level container for a route outing (event-sourced) |
| `track_points` | High-volume GPS breadcrumbs; direct inserts only |
| `entities_waypoint` | POIs dropped during a trip (event-sourced) |
| `entities_journal` | Free-text notes tied to a trip (event-sourced) |

`track_points` bypasses the event log because GPS can produce thousands of rows per hour. All other entities go through `writeEventAndApply` in `lib/db/events.ts`.

### Trip lifecycle

`createTrip` → `startTrip` → `endTrip`

Only one trip can be active at a time. `endTrip` computes total distance via Haversine from recorded track points.

### Navigation

Five tabs under `app/(tabs)/`:

| Tab | File |
|---|---|
| Trips | `index.tsx` |
| Map | `map.tsx` |
| Waypoints | `waypoints.tsx` |
| Journal | `journal.tsx` |
| Settings | `settings.tsx` |

### Key modules

- `lib/db/database.ts` — SQLite singleton with WAL mode, runs migrations on open
- `lib/db/migrations.ts` — versioned, append-only migration list
- `lib/db/repository.ts` — all CRUD; includes Haversine distance calculation
- `lib/db/events.ts` — event log writes (`writeEventAndApply`)
- `lib/db/export-import.ts` — ZIP export/import via `fflate`
- `lib/i18n/strings.ts` — UI strings for English, Thai, and Japanese
- `components/offline-map.tsx` — MapLibre map wrapper
- `constants/theme.ts` — light/dark colors and fonts
