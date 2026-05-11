import * as FileSystem from 'expo-file-system/legacy';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Buffer } from 'buffer';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

import { ATTACHMENT_DIR } from '@/lib/media/assets';

const DATA_FILENAME = 'data.json';
const MANIFEST_FILENAME = 'manifest.json';
const MEDIA_DIR = 'media';

type ExportOptions = {
  includeMedia: boolean;
  photosOnly: boolean;
  lastDays?: number | null;
};

type ExportData = {
  version: number;
  exported_at: number;
  data: {
    event_log: Record<string, unknown>[];
    people: Record<string, unknown>[];
    teams: Record<string, unknown>[];
    team_members: Record<string, unknown>[];
    site_teams: Record<string, unknown>[];
  };
};

type ExportManifest = {
  version: number;
  exported_at: number;
  media_root: string;
  attachments: ExportAttachment[];
};

type ExportAttachment = {
  id: string;
  owner_entity_type: string;
  owner_entity_id: string;
  mime_type: string;
  byte_size: number | null;
  sha256: string | null;
  file_name: string;
  created_at: number;
};

export async function exportToPackage(db: SQLiteDatabase, options: ExportOptions) {
  const exportedAt = Date.now();
  const filterTime = options.lastDays ? exportedAt - options.lastDays * 24 * 60 * 60 * 1000 : null;
  const exportName = `offgridops_export_${exportedAt}`;

  const eventQuery = filterTime
    ? 'SELECT * FROM event_log WHERE device_time >= ?;'
    : 'SELECT * FROM event_log;';
  const events = await db.getAllAsync<Record<string, unknown>>(
    eventQuery,
    ...(filterTime ? [filterTime] : [])
  );

  const payload: ExportData = {
    version: 2,
    exported_at: exportedAt,
    data: {
      event_log: events,
      people: await db.getAllAsync('SELECT * FROM people;'),
      teams: await db.getAllAsync('SELECT * FROM teams;'),
      team_members: await db.getAllAsync('SELECT * FROM team_members;'),
      site_teams: await db.getAllAsync('SELECT * FROM site_teams;'),
    },
  };

  const dataJson = JSON.stringify(payload);
  let shareUri = `${FileSystem.documentDirectory ?? ''}${exportName}.json`;

  await FileSystem.writeAsStringAsync(shareUri, dataJson, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  if (options.includeMedia) {
    const attachments = await listExportAttachments(db, filterTime, options.photosOnly);
    const manifest: ExportManifest = {
      version: 1,
      exported_at: exportedAt,
      media_root: MEDIA_DIR,
      attachments: [],
    };

    const zipEntries: Record<string, Uint8Array> = {
      [DATA_FILENAME]: strToU8(dataJson),
    };

    for (const attachment of attachments) {
      const extension = guessExtension(attachment.local_path, attachment.mime_type);
      const fileName = `${attachment.id}${extension}`;
      const info = await FileSystem.getInfoAsync(attachment.local_path);
      if (!info.exists) continue;
      const base64 = await FileSystem.readAsStringAsync(attachment.local_path, {
        encoding: FileSystem.EncodingType.Base64,
      });
      zipEntries[`${MEDIA_DIR}/${fileName}`] = base64ToUint8(base64);
      manifest.attachments.push({
        id: attachment.id,
        owner_entity_type: attachment.owner_entity_type,
        owner_entity_id: attachment.owner_entity_id,
        mime_type: attachment.mime_type,
        byte_size: attachment.byte_size ?? null,
        sha256: attachment.sha256 ?? null,
        file_name: fileName,
        created_at: attachment.created_at,
      });
    }

    zipEntries[MANIFEST_FILENAME] = strToU8(JSON.stringify(manifest));

    const zipPath = `${FileSystem.documentDirectory ?? ''}${exportName}.zip`;
    const zipped = zipSync(zipEntries, { level: 0 });
    await FileSystem.writeAsStringAsync(zipPath, uint8ToBase64(zipped), {
      encoding: FileSystem.EncodingType.Base64,
    });
    shareUri = zipPath;
  }

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(shareUri, {
      mimeType: options.includeMedia ? 'application/zip' : 'application/json',
      dialogTitle: 'Export OffGridOps data',
    });
  }

  return shareUri;
}

export async function importFromPackage(db: SQLiteDatabase) {
  const result = await DocumentPicker.getDocumentAsync({
    type: '*/*',
    multiple: true,
    copyToCacheDirectory: true,
  });

  if (result.canceled || !result.assets?.length) return null;

  const allEvents: Record<string, unknown>[] = [];
  const allPeople: Record<string, unknown>[] = [];
  const allTeams: Record<string, unknown>[] = [];
  const allTeamMembers: Record<string, unknown>[] = [];
  const allSiteTeams: Record<string, unknown>[] = [];
  const allAttachments: Record<string, unknown>[] = [];

  for (const asset of result.assets) {
    const uri = asset.uri;
    if (isZipFile(uri, asset.mimeType)) {
      const zipBase64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const entries = unzipSync(base64ToUint8(zipBase64));
      await readZipContents(
        entries,
        allEvents,
        allPeople,
        allTeams,
        allTeamMembers,
        allSiteTeams,
        allAttachments
      );
    } else {
      await readJsonBundle(
        uri,
        allEvents,
        allPeople,
        allTeams,
        allTeamMembers,
        allSiteTeams
      );
    }
  }

  if (
    allEvents.length === 0 &&
    allPeople.length === 0 &&
    allTeams.length === 0 &&
    allTeamMembers.length === 0 &&
    allSiteTeams.length === 0 &&
    allAttachments.length === 0
  ) {
    return null;
  }

  await db.withTransactionAsync(async () => {
    await bulkInsert(db, 'event_log', allEvents, 'ignore');
    await bulkInsert(db, 'people', allPeople, 'ignore');
    await bulkInsert(db, 'teams', allTeams, 'ignore');
    await bulkInsert(db, 'team_members', allTeamMembers, 'ignore');
    await bulkInsert(db, 'site_teams', allSiteTeams, 'ignore');
    await bulkInsert(db, 'attachments', allAttachments, 'replace');
  });

  return result.assets[0].uri;
}

async function readZipContents(
  entries: Record<string, Uint8Array>,
  allEvents: Record<string, unknown>[],
  allPeople: Record<string, unknown>[],
  allTeams: Record<string, unknown>[],
  allTeamMembers: Record<string, unknown>[],
  allSiteTeams: Record<string, unknown>[],
  allAttachments: Record<string, unknown>[]
) {
  const dataEntry = findZipEntry(entries, DATA_FILENAME);
  if (dataEntry) {
    const jsonText = strFromU8(dataEntry);
    mergeJsonPayload(jsonText, allEvents, allPeople, allTeams, allTeamMembers, allSiteTeams);
  }

  const manifestEntry = findZipEntry(entries, MANIFEST_FILENAME);
  if (!manifestEntry) return;
  const manifest = JSON.parse(strFromU8(manifestEntry)) as ExportManifest;
  if (!Array.isArray(manifest.attachments)) return;

  await FileSystem.makeDirectoryAsync(ATTACHMENT_DIR, { intermediates: true });
  const mediaRoot = manifest.media_root ?? MEDIA_DIR;

  for (const entry of manifest.attachments) {
    const key = `${mediaRoot}/${entry.file_name}`;
    const mediaEntry = findZipEntry(entries, key);
    if (!mediaEntry) continue;
    const destination = `${ATTACHMENT_DIR}${entry.file_name}`;
    const destInfo = await FileSystem.getInfoAsync(destination);
    if (!destInfo.exists) {
      await FileSystem.writeAsStringAsync(destination, uint8ToBase64(mediaEntry), {
        encoding: FileSystem.EncodingType.Base64,
      });
    }
    allAttachments.push({
      id: entry.id,
      owner_entity_type: entry.owner_entity_type,
      owner_entity_id: entry.owner_entity_id,
      mime_type: entry.mime_type,
      local_path: destination,
      byte_size: entry.byte_size ?? null,
      sha256: entry.sha256 ?? null,
      created_at: entry.created_at,
      upload_state: 'local',
      remote_url: null,
    });
  }
}

async function readJsonBundle(
  uri: string,
  allEvents: Record<string, unknown>[],
  allPeople: Record<string, unknown>[],
  allTeams: Record<string, unknown>[],
  allTeamMembers: Record<string, unknown>[],
  allSiteTeams: Record<string, unknown>[]
) {
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) return;
  const jsonText = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  mergeJsonPayload(jsonText, allEvents, allPeople, allTeams, allTeamMembers, allSiteTeams);
}

async function bulkInsert(
  db: SQLiteDatabase,
  table: string,
  rows: Record<string, unknown>[],
  conflictMode: 'ignore' | 'replace' | '' = ''
) {
  if (!rows.length) return;
  const first = rows[0];
  const columns = Object.keys(first);
  const placeholders = columns.map(() => '?').join(', ');
  const conflict = conflictMode ? `OR ${conflictMode.toUpperCase()}` : '';
  const stmt = `INSERT ${conflict} INTO ${table} (${columns.join(
    ', '
  )}) VALUES (${placeholders});`;

  for (const row of rows) {
    const values = columns.map((col) => (row[col] ?? null) as unknown);
    await db.runAsync(stmt, ...values);
  }
}

async function listExportAttachments(
  db: SQLiteDatabase,
  filterTime: number | null,
  photosOnly: boolean
) {
  const clauses: string[] = [];
  const params: (string | number)[] = [];
  if (filterTime) {
    clauses.push('created_at >= ?');
    params.push(filterTime);
  }
  if (photosOnly) {
    clauses.push("mime_type LIKE 'image/%'");
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return db.getAllAsync<{
    id: string;
    owner_entity_type: string;
    owner_entity_id: string;
    mime_type: string;
    local_path: string;
    byte_size: number | null;
    sha256: string | null;
    created_at: number;
  }>(`SELECT * FROM attachments ${where};`, ...params);
}

function guessExtension(path: string, mimeType: string) {
  if (mimeType.includes('mp4') || path.includes('.mp4')) return '.mp4';
  if (mimeType.includes('mov') || path.includes('.mov')) return '.mov';
  if (mimeType.includes('quicktime')) return '.mov';
  if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return '.jpg';
  if (mimeType.includes('png')) return '.png';
  if (path.includes('.png')) return '.png';
  if (path.includes('.jpg') || path.includes('.jpeg')) return '.jpg';
  return '.bin';
}

function isZipFile(uri: string, mimeType?: string | null) {
  if (mimeType?.includes('zip')) return true;
  return uri.toLowerCase().endsWith('.zip');
}

function mergeJsonPayload(
  jsonText: string,
  allEvents: Record<string, unknown>[],
  allPeople: Record<string, unknown>[],
  allTeams: Record<string, unknown>[],
  allTeamMembers: Record<string, unknown>[],
  allSiteTeams: Record<string, unknown>[]
) {
  const parsed = JSON.parse(jsonText) as ExportData & {
    events?: Record<string, unknown>[];
    data?: {
      event_log?: Record<string, unknown>[];
      people?: Record<string, unknown>[];
      teams?: Record<string, unknown>[];
      team_members?: Record<string, unknown>[];
      site_teams?: Record<string, unknown>[];
    };
  };

  if (Array.isArray(parsed.events)) {
    allEvents.push(...parsed.events);
  } else if (parsed.data?.event_log) {
    allEvents.push(...parsed.data.event_log);
  }

  if (Array.isArray(parsed.data?.people)) allPeople.push(...parsed.data.people);
  if (Array.isArray(parsed.data?.teams)) allTeams.push(...parsed.data.teams);
  if (Array.isArray(parsed.data?.team_members)) allTeamMembers.push(...parsed.data.team_members);
  if (Array.isArray(parsed.data?.site_teams)) allSiteTeams.push(...parsed.data.site_teams);
}

function findZipEntry(entries: Record<string, Uint8Array>, target: string) {
  if (entries[target]) return entries[target];
  const suffix = `/${target}`;
  for (const key of Object.keys(entries)) {
    if (key.endsWith(suffix)) return entries[key];
  }
  return null;
}

function base64ToUint8(base64: string) {
  if (!base64) return new Uint8Array();
  if (typeof Buffer !== 'undefined') {
    return Uint8Array.from(Buffer.from(base64, 'base64'));
  }
  const binary = typeof globalThis.atob === 'function' ? globalThis.atob(base64) : '';
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function uint8ToBase64(bytes: Uint8Array) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return typeof globalThis.btoa === 'function' ? globalThis.btoa(binary) : '';
}
