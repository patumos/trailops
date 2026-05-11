import type { SQLiteDatabase } from 'expo-sqlite';

import type { EventInput } from '@/lib/db/types';

const META_DEVICE_ID = 'device_id';
const META_DEVICE_SEQ = 'device_seq';

export async function writeEventAndApply(
  db: SQLiteDatabase,
  input: EventInput,
  applyEvent: (db: SQLiteDatabase, input: EventInput & StoredEventMeta) => Promise<void>
) {
  return db.withTransactionAsync(async () => {
    const deviceId = await getOrCreateDeviceId(db);
    const deviceSeq = await nextDeviceSeq(db);
    const deviceTime = Date.now();
    const eventId = generateId();
    const payloadJson = JSON.stringify(input.payload ?? {});
    const prevHash = await getLastHash(db, deviceId);
    const hash = computeHash(`${prevHash}|${eventId}|${payloadJson}|${deviceSeq}|${deviceTime}`);

    await db.runAsync(
      `INSERT INTO event_log (
        event_id,
        entity_type,
        entity_id,
        event_type,
        payload_json,
        device_id,
        actor_id,
        device_seq,
        device_time,
        server_time,
        hash,
        prev_hash,
        sync_state
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending');`,
      eventId,
      input.entity_type,
      input.entity_id,
      input.event_type,
      payloadJson,
      deviceId,
      input.actor_id ?? null,
      deviceSeq,
      deviceTime,
      null,
      hash,
      prevHash
    );

    await applyEvent(db, {
      ...input,
      event_id: eventId,
      device_id: deviceId,
      device_seq: deviceSeq,
      device_time: deviceTime,
      hash,
      prev_hash: prevHash,
    });

    return eventId;
  });
}

export type StoredEventMeta = {
  event_id: string;
  device_id: string;
  device_seq: number;
  device_time: number;
  hash: string;
  prev_hash: string;
};

async function getOrCreateDeviceId(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?;', META_DEVICE_ID);
  if (row?.value) return row.value;
  const deviceId = generateId();
  await db.runAsync('INSERT INTO meta (key, value) VALUES (?, ?);', META_DEVICE_ID, deviceId);
  return deviceId;
}

async function nextDeviceSeq(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?;', META_DEVICE_SEQ);
  const current = row?.value ? Number(row.value) : 0;
  const next = current + 1;
  if (row?.value) {
    await db.runAsync('UPDATE meta SET value = ? WHERE key = ?;', String(next), META_DEVICE_SEQ);
  } else {
    await db.runAsync('INSERT INTO meta (key, value) VALUES (?, ?);', META_DEVICE_SEQ, String(next));
  }
  return next;
}

async function getLastHash(db: SQLiteDatabase, deviceId: string) {
  const row = await db.getFirstAsync<{ hash: string }>(
    'SELECT hash FROM event_log WHERE device_id = ? ORDER BY device_seq DESC LIMIT 1;',
    deviceId
  );
  return row?.hash ?? '';
}

function computeHash(input: string) {
  let hash = 5381;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 33) ^ input.charCodeAt(i);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function generateId() {
  const timePart = Date.now().toString(16).padStart(12, '0');
  const randomPart = Math.floor(Math.random() * Number.MAX_SAFE_INTEGER)
    .toString(16)
    .padStart(12, '0');
  return `${timePart}-${randomPart.slice(0, 4)}-${randomPart.slice(4, 8)}-${randomPart.slice(8, 12)}`;
}
