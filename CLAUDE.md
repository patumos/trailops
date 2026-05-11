# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm install          # install dependencies
npm run start        # start Expo dev server (then press a/i for Android/iOS)
npm run android      # build and run on Android emulator/device
npm run ios          # build and run on iOS simulator/device
npm run web          # run in browser
npm run lint         # run ESLint via expo lint
```

### Offline places data

Place search reads from `assets/data/places.json`. Generate it from a GeoJSON source:

```bash
npm run prepare:places -- --input places.geojson --min-pop 5000
```

`assets/data/places.sample.json` is the fallback when `places.json` is absent.

### Map tiles

Map rendering requires a MapLibre-compatible style URL:

```
EXPO_PUBLIC_MAP_STYLE_URL=https://...
```

Map features are disabled on web and when this variable is unset.

## Architecture

### Overview

TrailOps is an offline-first trail/off-road companion app. It records GPS tracks, waypoints, and journal entries — all stored locally in SQLite with no network dependency.

### Data model

Four tables hold domain data:

| Table | Event-sourced? | Notes |
|---|---|---|
| `entities_trip` | Yes | Top-level container for a route outing |
| `track_points` | **No** | High-volume GPS breadcrumbs; direct inserts only |
| `entities_waypoint` | Yes | POIs dropped during a trip |
| `entities_journal` | Yes | Free-text notes tied to a trip |

`track_points` bypasses the event log because GPS can produce thousands of rows per hour — the overhead of event-sourcing at that frequency is prohibitive. All other entities go through `writeEventAndApply` in `lib/db/events.ts`.

**Waypoint categories:** `trailhead | camp | water | hazard | summit | viewpoint | parking | other`

**Trip lifecycle:** `createTrip` → `startTrip` (sets `is_active=1`, records `started_at`) → `endTrip` (computes `distance_m` via Haversine from track points, sets `is_active=0`). Only one trip should be active at a time; `getActiveTrip` enforces this by selecting `WHERE is_active = 1 LIMIT 1`.

### Event log & local-first writes

All writes to event-sourced entities go through `lib/db/events.ts → writeEventAndApply`. Each call:
1. Generates a device-scoped sequential ID + hash chain entry in `event_log`
2. Calls the supplied `applyEvent` callback in the same transaction to upsert the entity row

Entity tables are materialized views of the event log. The full state can be rebuilt by replaying events in order.

### Database

- `lib/db/database.ts` — singleton `getDatabase()`, opens `trailops.db` with WAL mode and foreign keys, runs migrations
- `lib/db/migrations.ts` — versioned append-only migration list (add new versions; never modify existing ones)
- `lib/db/provider.tsx` — `DatabaseProvider` / `useDatabase` React context
- `lib/db/repository.ts` — all CRUD for trips, track points, waypoints, and journal entries; includes `haversineMeters` for distance calculation
- `lib/db/types.ts` — canonical TypeScript types (`TripRecord`, `WaypointRecord`, `JournalRecord`, `TrackPointRecord`, input shapes)

### Context provider nesting (`app/_layout.tsx`)

`DatabaseProvider → LocaleProvider → ColorSchemeProvider → OfflineModeProvider → ThemeProvider → MapOverlayProvider`

### Navigation

Expo Router file-based routing. Five tabs under `app/(tabs)/`:

| File | Tab |
|---|---|
| `index.tsx` | Trips — list, create, start/end |
| `map.tsx` | Live map — auto-records track points when a trip is active |
| `waypoints.tsx` | All waypoints — drop at current GPS position |
| `journal.tsx` | Journal entries — tied to the active trip |
| `settings.tsx` | Language, dark mode, offline mode, export/import |

### GPS tracking

`app/(tabs)/map.tsx` subscribes to `Location.watchPositionAsync` whenever there is an active trip (5 s / 5 m intervals). Each location event calls `insertTrackPoint` directly (no event log). The subscription is torn down when the component unmounts or when the active trip changes.

### Internationalisation

All UI strings live in `lib/i18n/strings.ts` under `copy.en`, `copy.th`, `copy.ja`. Access via `const { t } = useLocale()`. Sections: `common`, `tabs`, `modal`, `settings`, `trips`, `waypoints`, `journal`.

### Theming

- `constants/theme.ts` — `Colors` (light/dark) and `Fonts`
- Call `useThemeColor({}, 'keyName')` in components rather than importing `Colors` directly

### Map

`components/offline-map.tsx` wraps `@maplibre/maplibre-react-native`. `MapOverlay` (`components/map-overlay.tsx`) is a full-screen map overlay controlled via `MapOverlayContext` — call `openMap(...)` to show it.

### Export / Import

`lib/db/export-import.ts` produces a ZIP bundle (via `fflate`) containing the event log, waypoints, and journal entries, plus optionally a `media/` directory.
