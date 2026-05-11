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

The place search feature reads from `assets/data/places.json`. Generate it from a GeoJSON source:

```bash
npm run prepare:places -- --input places.geojson --min-pop 5000
```

The `assets/data/places.sample.json` file is the fallback when `places.json` is absent.

### Map tiles

Map rendering requires an environment variable pointing to a MapLibre-compatible style URL:

```
EXPO_PUBLIC_MAP_STYLE_URL=https://...
```

Map features are disabled on web and when this variable is unset.

## Architecture

### Local-first design

The app is designed to work fully offline. The UI never directly mutates entity tables — all writes go through an **event log** (`event_log`). Every user action creates an event record with a device ID, sequential counter, timestamp, and a hash chain linking back to the previous event. Entity tables (`entities_site`, `entities_op`, `entities_task`, `entities_incident`) are materialized views rebuilt by replaying the event log.

The entry point for all writes is `lib/db/events.ts → writeEventAndApply`. Repository functions in `lib/db/repository.ts` call this, passing an `applyEvent` callback that upserts the entity row inside the same transaction.

### Database

- `lib/db/database.ts` — opens the SQLite database (WAL mode, foreign keys on), runs migrations, and runs one-time data migration scripts. The singleton `getDatabase()` is called once at startup via `DatabaseProvider`.
- `lib/db/migrations.ts` — versioned, append-only migration list. Add new versions here; never modify existing ones.
- `lib/db/provider.tsx` — `DatabaseProvider` / `useDatabase` React context that exposes the `db` handle throughout the app.
- `lib/db/repository.ts` — all entity CRUD (sites, ops, tasks, incidents). Also contains `rebuildEntitiesFromEvents` for full replay.
- `lib/db/types.ts` — canonical TypeScript types for all entity records and input shapes.

Migration scripts that transform data (not schema) live as separate files (`migrate-teams.ts`, `migrate-op-assignees.ts`) and are called once from `getDatabase()`.

### Context providers (app/_layout.tsx nesting order)

`DatabaseProvider → LocaleProvider → ColorSchemeProvider → OfflineModeProvider → ThemeProvider → MapOverlayProvider`

- **DatabaseProvider** (`lib/db/provider.tsx`) — SQLite handle
- **LocaleProvider** (`lib/i18n/locale-provider.tsx`) — active locale + `t` translation object
- **ColorSchemeProvider** (`lib/theme/color-scheme.tsx`) — user-overridable light/dark scheme
- **OfflineModeProvider** (`lib/app/offline-mode.tsx`) — flag for whether offline mode is active
- **MapOverlayProvider** (`lib/map/overlay-context.tsx`) — controls the full-screen map overlay rendered by `components/map-overlay.tsx` at the root level

### Navigation

Expo Router file-based routing. Main content lives under `app/(tabs)/`. Tabs: `index` (home), `sites`, `ops`, `tasks`, `incidents`, `teams`, `people`, `settings`. The `walking-map` screen is a stack route outside the tabs.

### Internationalisation

All UI strings live in `lib/i18n/strings.ts` under `copy.en`, `copy.th`, `copy.ja`. Access strings via `const { t } = useLocale()` — never hardcode display text.

### Theming

- `constants/theme.ts` — `Colors` (light/dark palettes) and `Fonts` (platform-appropriate font stacks)
- `hooks/use-theme-color.ts` — resolves a colour key to the current scheme's value
- Components should call `useThemeColor({}, 'keyName')` rather than importing `Colors` directly

### Map

`components/offline-map.tsx` wraps `@maplibre/maplibre-react-native`. It handles offline tile pack download/status, map snapshots (used as static previews when the overlay is closed), and heading-aware display. The `MapOverlay` component (`components/map-overlay.tsx`) is a full-screen modal-style overlay wired to `MapOverlayContext` — call `openMap(...)` from anywhere in the tree to show it.

### Export / Import

`lib/db/export-import.ts` produces a ZIP bundle (via `fflate`) containing `data.json` (event log + people/teams tables) and optionally a `media/` directory of attachments. Import replays the event log entries into the local database.

### Attachments / Media

`lib/media/assets.ts` defines `ATTACHMENT_DIR`. `lib/db/attachments.ts` manages the `attachments` table. `lib/media/action-sheet.ts` handles the platform media picker action sheet.
