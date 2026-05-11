export type WaypointCategory =
  | 'trailhead'
  | 'camp'
  | 'water'
  | 'hazard'
  | 'summit'
  | 'viewpoint'
  | 'parking'
  | 'other';

export type EntityType = 'trip' | 'waypoint' | 'journal';

// ── Input shapes ────────────────────────────────────────────────

export type TripInput = {
  name: string;
  description?: string | null;
};

export type WaypointInput = {
  trip_id: string;
  name: string;
  category?: WaypointCategory;
  lat: number;
  lng: number;
  note?: string | null;
};

export type JournalInput = {
  trip_id: string;
  body: string;
};

export type TrackPointInput = {
  trip_id: string;
  lat: number;
  lng: number;
  altitude_m?: number | null;
  accuracy_m?: number | null;
  heading?: number | null;
  speed_mps?: number | null;
  recorded_at: number;
};

export type EventInput = {
  entity_type: EntityType;
  entity_id: string;
  event_type: 'create' | 'update' | 'delete';
  payload: Record<string, unknown>;
  actor_id?: string | null;
};

// ── Record shapes (DB rows) ──────────────────────────────────────

export type TripRecord = {
  id: string;
  name: string;
  description: string | null;
  is_active: number;
  started_at: number | null;
  ended_at: number | null;
  distance_m: number;
  updated_at: number;
  is_deleted: number;
};

export type WaypointRecord = {
  id: string;
  trip_id: string;
  name: string;
  category: string;
  lat: number;
  lng: number;
  note: string | null;
  updated_at: number;
  is_deleted: number;
};

export type JournalRecord = {
  id: string;
  trip_id: string;
  body: string;
  updated_at: number;
  is_deleted: number;
};

export type TrackPointRecord = {
  id: string;
  trip_id: string;
  lat: number;
  lng: number;
  altitude_m: number | null;
  accuracy_m: number | null;
  heading: number | null;
  speed_mps: number | null;
  recorded_at: number;
};
