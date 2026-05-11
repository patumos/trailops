import type { SQLiteDatabase } from 'expo-sqlite';

export async function clearDemoData(db: SQLiteDatabase) {
  await db.withTransactionAsync(async () => {
    await db.execAsync('DELETE FROM attachments;');
    await db.execAsync('DELETE FROM event_log;');
    await db.execAsync('DELETE FROM entities_incident;');
    await db.execAsync('DELETE FROM entities_task;');
    await db.execAsync('DELETE FROM entities_op;');
    await db.execAsync('DELETE FROM entities_site;');
    await db.execAsync('DELETE FROM team_presets;');
    await db.execAsync('DELETE FROM team_members;');
    await db.execAsync('DELETE FROM site_teams;');
    await db.execAsync('DELETE FROM teams;');
    await db.execAsync('DELETE FROM people;');
    await db.execAsync('DELETE FROM meta WHERE key NOT IN ("device_id", "device_seq", "app_locale");');
  });
}
