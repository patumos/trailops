import * as FileSystem from 'expo-file-system/legacy';
import type { SQLiteDatabase } from 'expo-sqlite';

export type AttachmentInput = {
  owner_entity_type: 'site' | 'op' | 'task' | 'incident';
  owner_entity_id: string;
  mime_type: string;
  local_path: string;
  byte_size: number | null;
  sha256?: string | null;
};

export async function createAttachment(db: SQLiteDatabase, input: AttachmentInput) {
  const id = createId();
  await db.runAsync(
    `INSERT INTO attachments (
      id,
      owner_entity_type,
      owner_entity_id,
      mime_type,
      local_path,
      byte_size,
      sha256,
      created_at,
      upload_state,
      remote_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    id,
    input.owner_entity_type,
    input.owner_entity_id,
    input.mime_type,
    input.local_path,
    input.byte_size,
    input.sha256 ?? null,
    Date.now(),
    'local',
    null
  );
  return id;
}

export async function listAttachmentCounts(
  db: SQLiteDatabase,
  entityType: AttachmentInput['owner_entity_type'],
  entityIds: string[]
) {
  if (entityIds.length === 0) return {} as Record<string, number>;
  const placeholders = entityIds.map(() => '?').join(', ');
  const rows = await db.getAllAsync<{ owner_entity_id: string; count: number }>(
    `SELECT owner_entity_id, COUNT(*) as count
     FROM attachments
     WHERE owner_entity_type = ? AND owner_entity_id IN (${placeholders})
     GROUP BY owner_entity_id;`,
    entityType,
    ...entityIds
  );
  return rows.reduce<Record<string, number>>((acc, row) => {
    acc[row.owner_entity_id] = row.count;
    return acc;
  }, {});
}

export async function listAttachmentPreviews(
  db: SQLiteDatabase,
  entityType: AttachmentInput['owner_entity_type'],
  entityIds: string[]
) {
  if (entityIds.length === 0) return {} as Record<string, { local_path: string; mime_type: string }>;
  const placeholders = entityIds.map(() => '?').join(', ');
  const rows = await db.getAllAsync<{ owner_entity_id: string; local_path: string; mime_type: string }>(
    `SELECT owner_entity_id, local_path, mime_type
     FROM attachments
     WHERE owner_entity_type = ? AND owner_entity_id IN (${placeholders})
     ORDER BY created_at DESC;`,
    entityType,
    ...entityIds
  );
  return rows.reduce<Record<string, { local_path: string; mime_type: string }>>((acc, row) => {
    if (!acc[row.owner_entity_id]) {
      acc[row.owner_entity_id] = { local_path: row.local_path, mime_type: row.mime_type };
    }
    return acc;
  }, {});
}

export async function listAttachmentsByEntity(
  db: SQLiteDatabase,
  entityType: AttachmentInput['owner_entity_type'],
  entityId: string
) {
  return db.getAllAsync<{ id: string; local_path: string; mime_type: string }>(
    `SELECT id, local_path, mime_type
     FROM attachments
     WHERE owner_entity_type = ? AND owner_entity_id = ?
     ORDER BY created_at DESC;`,
    entityType,
    entityId
  );
}

export async function deleteAttachment(db: SQLiteDatabase, id: string, localPath?: string | null) {
  await db.runAsync('DELETE FROM attachments WHERE id = ?;', id);
  if (localPath) {
    const info = await FileSystem.getInfoAsync(localPath);
    if (info.exists) {
      await FileSystem.deleteAsync(localPath, { idempotent: true });
    }
  }
}

function createId() {
  const timePart = Date.now().toString(16).padStart(12, '0');
  const randomPart = Math.floor(Math.random() * Number.MAX_SAFE_INTEGER)
    .toString(16)
    .padStart(12, '0');
  return `${timePart}-${randomPart.slice(0, 4)}-${randomPart.slice(4, 8)}-${randomPart.slice(8, 12)}`;
}
