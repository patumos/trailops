import type { SQLiteDatabase } from 'expo-sqlite';

export async function clearDemoData(db: SQLiteDatabase) {
  await db.withTransactionAsync(async () => {
    await db.execAsync('DELETE FROM attachments;');
    await db.execAsync('DELETE FROM event_log;');
    await db.execAsync('DELETE FROM entities_journal;');
    await db.execAsync('DELETE FROM entities_waypoint;');
    await db.execAsync('DELETE FROM track_points;');
    await db.execAsync('DELETE FROM entities_trip;');
    await db.execAsync(
      'DELETE FROM meta WHERE key NOT IN ("device_id", "device_seq", "app_locale");'
    );
  });
}
