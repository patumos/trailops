import type { SQLiteDatabase } from 'expo-sqlite';

import { writeEventAndApply } from '@/lib/db/events';
import type {
  EventInput,
  JournalInput,
  JournalRecord,
  TrackPointInput,
  TrackPointRecord,
  TripInput,
  TripRecord,
  WaypointInput,
  WaypointRecord,
} from '@/lib/db/types';

// ── Trips ────────────────────────────────────────────────────────

export async function listTrips(db: SQLiteDatabase) {
  return db.getAllAsync<TripRecord>(
    'SELECT * FROM entities_trip WHERE is_deleted = 0 ORDER BY updated_at DESC;'
  );
}

export async function getTrip(db: SQLiteDatabase, id: string) {
  return db.getFirstAsync<TripRecord>(
    'SELECT * FROM entities_trip WHERE id = ? AND is_deleted = 0;',
    id
  );
}

export async function getActiveTrip(db: SQLiteDatabase) {
  return db.getFirstAsync<TripRecord>(
    'SELECT * FROM entities_trip WHERE is_active = 1 AND is_deleted = 0 LIMIT 1;'
  );
}

export async function createTrip(db: SQLiteDatabase, input: TripInput) {
  const entityId = createEntityId();
  await writeEventAndApply(
    db,
    {
      entity_type: 'trip',
      entity_id: entityId,
      event_type: 'create',
      payload: {
        name: input.name,
        description: input.description ?? null,
        is_active: 0,
        started_at: null,
        ended_at: null,
        distance_m: 0,
      },
    },
    applyEvent
  );
  return entityId;
}

export async function updateTrip(db: SQLiteDatabase, id: string, updates: Partial<TripInput>) {
  await writeEventAndApply(
    db,
    { entity_type: 'trip', entity_id: id, event_type: 'update', payload: updates },
    applyEvent
  );
}

export async function startTrip(db: SQLiteDatabase, id: string) {
  await writeEventAndApply(
    db,
    {
      entity_type: 'trip',
      entity_id: id,
      event_type: 'update',
      payload: { is_active: 1, started_at: Date.now(), ended_at: null },
    },
    applyEvent
  );
}

export async function endTrip(db: SQLiteDatabase, id: string) {
  const distance = await computeTripDistance(db, id);
  await writeEventAndApply(
    db,
    {
      entity_type: 'trip',
      entity_id: id,
      event_type: 'update',
      payload: { is_active: 0, ended_at: Date.now(), distance_m: distance },
    },
    applyEvent
  );
}

export async function deleteTrip(db: SQLiteDatabase, id: string) {
  await writeEventAndApply(
    db,
    { entity_type: 'trip', entity_id: id, event_type: 'delete', payload: {} },
    applyEvent
  );
}

// ── Track points (direct insert — no event log) ──────────────────

export async function insertTrackPoint(db: SQLiteDatabase, input: TrackPointInput) {
  const id = createEntityId();
  await db.runAsync(
    `INSERT INTO track_points (id, trip_id, lat, lng, altitude_m, accuracy_m, heading, speed_mps, recorded_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    id,
    input.trip_id,
    input.lat,
    input.lng,
    input.altitude_m ?? null,
    input.accuracy_m ?? null,
    input.heading ?? null,
    input.speed_mps ?? null,
    input.recorded_at
  );
  return id;
}

export async function listTrackPoints(db: SQLiteDatabase, tripId: string) {
  return db.getAllAsync<TrackPointRecord>(
    'SELECT * FROM track_points WHERE trip_id = ? ORDER BY recorded_at ASC;',
    tripId
  );
}

export async function deleteTrackPoints(db: SQLiteDatabase, tripId: string) {
  await db.runAsync('DELETE FROM track_points WHERE trip_id = ?;', tripId);
}

// ── Waypoints ────────────────────────────────────────────────────

export async function listWaypoints(db: SQLiteDatabase) {
  return db.getAllAsync<WaypointRecord>(
    'SELECT * FROM entities_waypoint WHERE is_deleted = 0 ORDER BY updated_at DESC;'
  );
}

export async function listWaypointsByTrip(db: SQLiteDatabase, tripId: string) {
  return db.getAllAsync<WaypointRecord>(
    'SELECT * FROM entities_waypoint WHERE trip_id = ? AND is_deleted = 0 ORDER BY updated_at DESC;',
    tripId
  );
}

export async function createWaypoint(db: SQLiteDatabase, input: WaypointInput) {
  const entityId = createEntityId();
  await writeEventAndApply(
    db,
    {
      entity_type: 'waypoint',
      entity_id: entityId,
      event_type: 'create',
      payload: {
        trip_id: input.trip_id,
        name: input.name,
        category: input.category ?? 'other',
        lat: input.lat,
        lng: input.lng,
        note: input.note ?? null,
      },
    },
    applyEvent
  );
  return entityId;
}

export async function updateWaypoint(
  db: SQLiteDatabase,
  id: string,
  updates: Partial<WaypointInput>
) {
  await writeEventAndApply(
    db,
    { entity_type: 'waypoint', entity_id: id, event_type: 'update', payload: updates },
    applyEvent
  );
}

export async function deleteWaypoint(db: SQLiteDatabase, id: string) {
  await writeEventAndApply(
    db,
    { entity_type: 'waypoint', entity_id: id, event_type: 'delete', payload: {} },
    applyEvent
  );
}

// ── Journal ──────────────────────────────────────────────────────

export async function listJournalEntries(db: SQLiteDatabase) {
  return db.getAllAsync<JournalRecord>(
    'SELECT * FROM entities_journal WHERE is_deleted = 0 ORDER BY updated_at DESC;'
  );
}

export async function listJournalEntriesByTrip(db: SQLiteDatabase, tripId: string) {
  return db.getAllAsync<JournalRecord>(
    'SELECT * FROM entities_journal WHERE trip_id = ? AND is_deleted = 0 ORDER BY updated_at DESC;',
    tripId
  );
}

export async function createJournalEntry(db: SQLiteDatabase, input: JournalInput) {
  const entityId = createEntityId();
  await writeEventAndApply(
    db,
    {
      entity_type: 'journal',
      entity_id: entityId,
      event_type: 'create',
      payload: { trip_id: input.trip_id, body: input.body },
    },
    applyEvent
  );
  return entityId;
}

export async function updateJournalEntry(
  db: SQLiteDatabase,
  id: string,
  updates: Partial<JournalInput>
) {
  await writeEventAndApply(
    db,
    { entity_type: 'journal', entity_id: id, event_type: 'update', payload: updates },
    applyEvent
  );
}

export async function deleteJournalEntry(db: SQLiteDatabase, id: string) {
  await writeEventAndApply(
    db,
    { entity_type: 'journal', entity_id: id, event_type: 'delete', payload: {} },
    applyEvent
  );
}

// ── Event application ────────────────────────────────────────────

async function applyEvent(db: SQLiteDatabase, input: EventInput & { device_time: number }) {
  switch (input.entity_type) {
    case 'trip':
      await applyTripEvent(db, input);
      return;
    case 'waypoint':
      await applyWaypointEvent(db, input);
      return;
    case 'journal':
      await applyJournalEvent(db, input);
      return;
    default:
      return;
  }
}

async function applyTripEvent(db: SQLiteDatabase, input: EventInput & { device_time: number }) {
  const existing = await db.getFirstAsync<TripRecord>(
    'SELECT * FROM entities_trip WHERE id = ?;',
    input.entity_id
  );
  const merged: TripRecord = {
    id: input.entity_id,
    name: coalesce(input.payload.name, existing?.name ?? ''),
    description: coalesce(input.payload.description, existing?.description ?? null),
    is_active: coalesce(input.payload.is_active, existing?.is_active ?? 0) as number,
    started_at: coalesce(input.payload.started_at, existing?.started_at ?? null),
    ended_at: coalesce(input.payload.ended_at, existing?.ended_at ?? null),
    distance_m: coalesce(input.payload.distance_m, existing?.distance_m ?? 0) as number,
    updated_at: input.device_time,
    is_deleted: input.event_type === 'delete' ? 1 : (existing?.is_deleted ?? 0),
  };
  await db.runAsync(
    `INSERT INTO entities_trip (id, name, description, is_active, started_at, ended_at, distance_m, updated_at, is_deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       description = excluded.description,
       is_active = excluded.is_active,
       started_at = excluded.started_at,
       ended_at = excluded.ended_at,
       distance_m = excluded.distance_m,
       updated_at = excluded.updated_at,
       is_deleted = excluded.is_deleted;`,
    merged.id, merged.name, merged.description, merged.is_active,
    merged.started_at, merged.ended_at, merged.distance_m,
    merged.updated_at, merged.is_deleted
  );
}

async function applyWaypointEvent(
  db: SQLiteDatabase,
  input: EventInput & { device_time: number }
) {
  const existing = await db.getFirstAsync<WaypointRecord>(
    'SELECT * FROM entities_waypoint WHERE id = ?;',
    input.entity_id
  );
  const merged: WaypointRecord = {
    id: input.entity_id,
    trip_id: coalesce(input.payload.trip_id, existing?.trip_id ?? ''),
    name: coalesce(input.payload.name, existing?.name ?? ''),
    category: coalesce(input.payload.category, existing?.category ?? 'other'),
    lat: coalesce(input.payload.lat, existing?.lat ?? 0) as number,
    lng: coalesce(input.payload.lng, existing?.lng ?? 0) as number,
    note: coalesce(input.payload.note, existing?.note ?? null),
    updated_at: input.device_time,
    is_deleted: input.event_type === 'delete' ? 1 : (existing?.is_deleted ?? 0),
  };
  await db.runAsync(
    `INSERT INTO entities_waypoint (id, trip_id, name, category, lat, lng, note, updated_at, is_deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       trip_id = excluded.trip_id,
       name = excluded.name,
       category = excluded.category,
       lat = excluded.lat,
       lng = excluded.lng,
       note = excluded.note,
       updated_at = excluded.updated_at,
       is_deleted = excluded.is_deleted;`,
    merged.id, merged.trip_id, merged.name, merged.category,
    merged.lat, merged.lng, merged.note, merged.updated_at, merged.is_deleted
  );
}

async function applyJournalEvent(
  db: SQLiteDatabase,
  input: EventInput & { device_time: number }
) {
  const existing = await db.getFirstAsync<JournalRecord>(
    'SELECT * FROM entities_journal WHERE id = ?;',
    input.entity_id
  );
  const merged: JournalRecord = {
    id: input.entity_id,
    trip_id: coalesce(input.payload.trip_id, existing?.trip_id ?? ''),
    body: coalesce(input.payload.body, existing?.body ?? ''),
    updated_at: input.device_time,
    is_deleted: input.event_type === 'delete' ? 1 : (existing?.is_deleted ?? 0),
  };
  await db.runAsync(
    `INSERT INTO entities_journal (id, trip_id, body, updated_at, is_deleted)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       trip_id = excluded.trip_id,
       body = excluded.body,
       updated_at = excluded.updated_at,
       is_deleted = excluded.is_deleted;`,
    merged.id, merged.trip_id, merged.body, merged.updated_at, merged.is_deleted
  );
}

// ── Helpers ──────────────────────────────────────────────────────

async function computeTripDistance(db: SQLiteDatabase, tripId: string): Promise<number> {
  const points = await db.getAllAsync<{ lat: number; lng: number }>(
    'SELECT lat, lng FROM track_points WHERE trip_id = ? ORDER BY recorded_at ASC;',
    tripId
  );
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineMeters(points[i - 1].lat, points[i - 1].lng, points[i].lat, points[i].lng);
  }
  return total;
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function coalesce<T>(value: unknown, fallback: T): T {
  if (value === undefined) return fallback;
  return value as T;
}

function createEntityId() {
  const timePart = Date.now().toString(16).padStart(12, '0');
  const randomPart = Math.floor(Math.random() * Number.MAX_SAFE_INTEGER)
    .toString(16)
    .padStart(12, '0');
  return `${timePart}-${randomPart.slice(0, 4)}-${randomPart.slice(4, 8)}-${randomPart.slice(8, 12)}`;
}
