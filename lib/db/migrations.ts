export type Migration = {
  version: number;
  statements: string[];
};

export const migrations: Migration[] = [
  {
    version: 1,
    statements: [
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at INTEGER NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS entities_trip (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NULL,
        is_active INTEGER NOT NULL DEFAULT 0,
        started_at INTEGER NULL,
        ended_at INTEGER NULL,
        distance_m REAL NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        is_deleted INTEGER NOT NULL DEFAULT 0
      );`,
      `CREATE TABLE IF NOT EXISTS track_points (
        id TEXT PRIMARY KEY,
        trip_id TEXT NOT NULL,
        lat REAL NOT NULL,
        lng REAL NOT NULL,
        altitude_m REAL NULL,
        accuracy_m REAL NULL,
        heading REAL NULL,
        speed_mps REAL NULL,
        recorded_at INTEGER NOT NULL
      );`,
      `CREATE INDEX IF NOT EXISTS idx_track_points_trip ON track_points (trip_id, recorded_at);`,
      `CREATE TABLE IF NOT EXISTS entities_waypoint (
        id TEXT PRIMARY KEY,
        trip_id TEXT NOT NULL,
        name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'other',
        lat REAL NOT NULL,
        lng REAL NOT NULL,
        note TEXT NULL,
        updated_at INTEGER NOT NULL,
        is_deleted INTEGER NOT NULL DEFAULT 0
      );`,
      `CREATE INDEX IF NOT EXISTS idx_waypoints_trip ON entities_waypoint (trip_id);`,
      `CREATE TABLE IF NOT EXISTS entities_journal (
        id TEXT PRIMARY KEY,
        trip_id TEXT NOT NULL,
        body TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        is_deleted INTEGER NOT NULL DEFAULT 0
      );`,
      `CREATE INDEX IF NOT EXISTS idx_journal_trip ON entities_journal (trip_id);`,
      `CREATE TABLE IF NOT EXISTS event_log (
        event_id TEXT PRIMARY KEY,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        device_id TEXT NOT NULL,
        actor_id TEXT NULL,
        device_seq INTEGER NOT NULL,
        device_time INTEGER NOT NULL,
        server_time INTEGER NULL,
        hash TEXT NOT NULL,
        prev_hash TEXT NOT NULL,
        sync_state TEXT NOT NULL DEFAULT 'pending'
      );`,
      `CREATE INDEX IF NOT EXISTS idx_event_log_sync ON event_log (sync_state, device_time);`,
      `CREATE INDEX IF NOT EXISTS idx_event_log_entity ON event_log (entity_type, entity_id, device_time);`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_event_log_device_seq ON event_log (device_id, device_seq);`,
      `CREATE TABLE IF NOT EXISTS attachments (
        id TEXT PRIMARY KEY,
        owner_entity_type TEXT NOT NULL,
        owner_entity_id TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        local_path TEXT NOT NULL,
        byte_size INTEGER NULL,
        sha256 TEXT NULL,
        created_at INTEGER NOT NULL,
        upload_state TEXT NOT NULL,
        remote_url TEXT NULL
      );`,
      `CREATE INDEX IF NOT EXISTS idx_attachments_owner ON attachments (owner_entity_type, owner_entity_id);`,
    ],
  },
];
