import type { SQLiteDatabase } from 'expo-sqlite';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const MIN = 60_000;

function uid(): string {
  const t = Date.now().toString(16).padStart(12, '0');
  const r = Math.floor(Math.random() * Number.MAX_SAFE_INTEGER).toString(16).padStart(12, '0');
  return `${t}-${r.slice(0, 4)}-${r.slice(4, 8)}-${r.slice(8, 12)}`;
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function buildPath(
  keypoints: Array<[number, number]>,
  stepsPerSegment: number
): Array<[number, number]> {
  const path: Array<[number, number]> = [];
  const noise = 0.00012;
  for (let i = 0; i < keypoints.length - 1; i++) {
    const [lat1, lng1] = keypoints[i];
    const [lat2, lng2] = keypoints[i + 1];
    for (let s = 0; s < stepsPerSegment; s++) {
      const t = s / stepsPerSegment;
      path.push([
        lerp(lat1, lat2, t) + (Math.random() - 0.5) * noise,
        lerp(lng1, lng2, t) + (Math.random() - 0.5) * noise,
      ]);
    }
  }
  path.push(keypoints[keypoints.length - 1]);
  return path;
}

async function insertTrip(
  db: SQLiteDatabase,
  id: string,
  name: string,
  description: string,
  startedAt: number,
  endedAt: number,
  distanceM: number
) {
  await db.runAsync(
    `INSERT OR IGNORE INTO entities_trip
       (id, name, description, is_active, started_at, ended_at, distance_m, updated_at, is_deleted)
     VALUES (?, ?, ?, 0, ?, ?, ?, ?, 0);`,
    id, name, description, startedAt, endedAt, distanceM, endedAt
  );
}

async function insertWaypoint(
  db: SQLiteDatabase,
  tripId: string,
  name: string,
  category: string,
  lat: number,
  lng: number,
  note: string | null,
  at: number
) {
  await db.runAsync(
    `INSERT OR IGNORE INTO entities_waypoint
       (id, trip_id, name, category, lat, lng, note, updated_at, is_deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0);`,
    uid(), tripId, name, category, lat, lng, note, at
  );
}

async function insertJournal(
  db: SQLiteDatabase,
  tripId: string,
  body: string,
  at: number
) {
  await db.runAsync(
    `INSERT OR IGNORE INTO entities_journal
       (id, trip_id, body, updated_at, is_deleted)
     VALUES (?, ?, ?, ?, 0);`,
    uid(), tripId, body, at
  );
}

async function insertPoints(
  db: SQLiteDatabase,
  tripId: string,
  path: Array<[number, number]>,
  startAt: number,
  intervalMs: number,
  baseAltitude: number,
  altGainPerStep: number
) {
  for (let i = 0; i < path.length; i++) {
    const [lat, lng] = path[i];
    await db.runAsync(
      `INSERT OR IGNORE INTO track_points
         (id, trip_id, lat, lng, altitude_m, accuracy_m, heading, speed_mps, recorded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      uid(), tripId, lat, lng,
      baseAltitude + i * altGainPerStep + (Math.random() - 0.5) * 4,
      3 + Math.random() * 2,
      (i / path.length) * 360,
      1.0 + Math.random() * 0.8,
      startAt + i * intervalMs
    );
  }
}

export async function seedDemoData(db: SQLiteDatabase): Promise<boolean> {
  const existing = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM meta WHERE key = 'demo_seeded';"
  );
  if (existing) return false;

  const now = Date.now();

  // ── Trip 1: Doi Suthep Summit Trail (14 days ago) ───────────────
  const t1Id = uid();
  const t1Start = now - 14 * DAY + 6 * HOUR;
  const t1End = t1Start + 5 * HOUR;

  await insertTrip(db, t1Id,
    'Doi Suthep Summit Trail',
    'Classic day hike to the summit via the nature trail. Stunning views over Chiang Mai.',
    t1Start, t1End, 8_340
  );

  const t1Path = buildPath([
    [18.8048, 98.9219],
    [18.8089, 98.9254],
    [18.8130, 98.9298],
    [18.8160, 98.9355],
    [18.8195, 98.9445],
    [18.8210, 98.9462],
  ], 8);
  await insertPoints(db, t1Id, t1Path, t1Start, 3 * MIN, 380, 25);

  await insertWaypoint(db, t1Id, 'Trailhead Parking', 'trailhead', 18.8048, 98.9219,
    'Free parking. Start early to avoid crowds.', t1Start);
  await insertWaypoint(db, t1Id, 'Stream Crossing', 'water', 18.8130, 98.9298,
    'Clear mountain stream — reliable water source.', t1Start + 90 * MIN);
  await insertWaypoint(db, t1Id, 'Viewpoint Shelter', 'viewpoint', 18.8195, 98.9445,
    'Shaded benches, good lunch spot.', t1Start + 3 * HOUR);
  await insertWaypoint(db, t1Id, 'Doi Suthep Summit', 'summit', 18.8210, 98.9462,
    '1,676 m. 360° views on clear days.', t1Start + 3.5 * HOUR);

  await insertJournal(db, t1Id,
    'Started at dawn to beat the heat. The forest trail is in great shape after last week\'s rain — firm underfoot with good traction. Spotted a pair of hornbills near the stream crossing.',
    t1Start + HOUR);
  await insertJournal(db, t1Id,
    'Summit by 09:30. Crystal clear sky, could see all the way to the plains. Descent took 1.5 hrs. Knees felt the switchbacks — trekking poles next time.',
    t1End - 30 * MIN);

  // ── Trip 2: Mae Kampong Village Trek (7 days ago) ───────────────
  const t2Id = uid();
  const t2Start = now - 7 * DAY + 7 * HOUR;
  const t2End = t2Start + 4.5 * HOUR;

  await insertTrip(db, t2Id,
    'Mae Kampong Village Trek',
    'Loop trail through the hill tribe village and Ban Huay Khao waterfall.',
    t2Start, t2End, 6_120
  );

  const t2Path = buildPath([
    [18.9012, 99.1890],
    [18.9055, 99.1932],
    [18.9098, 99.1978],
    [18.9145, 99.2020],
    [18.9200, 99.2060],
    [18.9145, 99.2095],
    [18.9090, 99.2045],
    [18.9040, 99.1980],
    [18.9012, 99.1890],
  ], 6);
  await insertPoints(db, t2Id, t2Path, t2Start, 2.5 * MIN, 690, 5);

  await insertWaypoint(db, t2Id, 'Mae Kampong Trailhead', 'trailhead', 18.9012, 99.1890,
    'Park by the tea shop. Trail starts behind the bridge.', t2Start);
  await insertWaypoint(db, t2Id, 'Campsite Flat', 'camp', 18.9055, 99.1932,
    'Flat ground, fire ring, nearby water source.', t2Start + 45 * MIN);
  await insertWaypoint(db, t2Id, 'Ban Huay Khao Waterfall', 'water', 18.9145, 99.2020,
    '15 m drop, swimmable pool at the base.', t2Start + 2 * HOUR);
  await insertWaypoint(db, t2Id, 'Hill Tribe Viewpoint', 'viewpoint', 18.9200, 99.2060,
    'Views over the valley and coffee terraces.', t2Start + 2.5 * HOUR);

  await insertJournal(db, t2Id,
    'Loop trail is well-marked. Waterfall was flowing strong — took a quick dip in the pool. Water temp was cold but refreshing at midday.',
    t2Start + 2.5 * HOUR);
  await insertJournal(db, t2Id,
    'Finished the loop by 11:30. Stopped at the village tea house on the way out — excellent oolong. Would do this one again as an overnight with camp gear.',
    t2End - 45 * MIN);

  // ── Trip 3: Huay Tung Tao Lakeside Ride (3 days ago) ───────────
  const t3Id = uid();
  const t3Start = now - 3 * DAY + 7 * HOUR;
  const t3End = t3Start + 2 * HOUR;

  await insertTrip(db, t3Id,
    'Huay Tung Tao Lakeside Ride',
    'MTB loop around the reservoir. Fast singletrack on the north shore.',
    t3Start, t3End, 12_800
  );

  const t3Path = buildPath([
    [18.8317, 98.8967],
    [18.8360, 98.9020],
    [18.8410, 98.9075],
    [18.8450, 98.9115],
    [18.8410, 98.9160],
    [18.8360, 98.9190],
    [18.8300, 98.9155],
    [18.8260, 98.9100],
    [18.8280, 98.9040],
    [18.8317, 98.8967],
  ], 7);
  await insertPoints(db, t3Id, t3Path, t3Start, MIN, 340, 1);

  await insertWaypoint(db, t3Id, 'Reservoir Parking', 'parking', 18.8317, 98.8967,
    'Entry fee 20 THB. Opens 06:00.', t3Start);
  await insertWaypoint(db, t3Id, 'Rock Drop Section', 'hazard', 18.8410, 98.9075,
    'Loose rocks after the descent — walk if unsure.', t3Start + 40 * MIN);
  await insertWaypoint(db, t3Id, 'North Shore Picnic Spot', 'viewpoint', 18.8450, 98.9115,
    'Great view of the dam wall. Food vendors on weekends.', t3Start + HOUR);

  await insertJournal(db, t3Id,
    'North shore singletrack is in prime condition. Caught some air off the root drop near the dam. Fast lap — could push for sub-90 min next time.',
    t3End - 20 * MIN);

  await db.runAsync(
    "INSERT INTO meta (key, value) VALUES ('demo_seeded', '1');"
  );

  return true;
}
