import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useDatabase } from '@/lib/db/provider';
import { createTrip, deleteTrip, endTrip, listTrips, startTrip } from '@/lib/db/repository';
import type { TripRecord } from '@/lib/db/types';
import { useLocale } from '@/lib/i18n/locale-provider';

function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

function formatDate(ms: number | null): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString();
}

export default function TripsScreen() {
  const { t } = useLocale();
  const insets = useSafeAreaInsets();
  const { db, ready } = useDatabase();
  const primaryColor = useThemeColor({}, 'primary');
  const onPrimaryColor = useThemeColor({}, 'onPrimary');
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');
  const dangerColor = useThemeColor({}, 'danger');

  const [trips, setTrips] = useState<TripRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [newName, setNewName] = useState('');

  const load = useCallback(async () => {
    if (!db) return;
    const rows = await listTrips(db);
    setTrips(rows);
  }, [db]);

  useEffect(() => {
    if (ready) load();
  }, [ready, load]);

  const handleCreate = useCallback(async () => {
    if (!db) return;
    Alert.prompt(
      t.trips.createTitle,
      t.trips.namePlaceholder,
      async (name) => {
        if (!name?.trim()) return;
        setLoading(true);
        await createTrip(db, { name: name.trim() });
        await load();
        setLoading(false);
      },
      'plain-text'
    );
  }, [db, load, t]);

  const handleStart = useCallback(
    async (trip: TripRecord) => {
      if (!db) return;
      await startTrip(db, trip.id);
      await load();
    },
    [db, load]
  );

  const handleEnd = useCallback(
    async (trip: TripRecord) => {
      if (!db) return;
      await endTrip(db, trip.id);
      await load();
    },
    [db, load]
  );

  const handleDelete = useCallback(
    (trip: TripRecord) => {
      Alert.alert(t.trips.deleteTitle, t.trips.deleteBody, [
        { text: t.common.cancel, style: 'cancel' },
        {
          text: t.common.delete,
          style: 'destructive',
          onPress: async () => {
            if (!db) return;
            await deleteTrip(db, trip.id);
            await load();
          },
        },
      ]);
    },
    [db, load, t]
  );

  return (
    <ThemedView style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <ThemedText type="title">{t.trips.title}</ThemedText>
        <ThemedText style={styles.subtitle}>{t.trips.subtitle}</ThemedText>
      </View>

      <Pressable
        style={[styles.addButton, { backgroundColor: primaryColor }]}
        onPress={handleCreate}>
        <ThemedText style={[styles.addButtonText, { color: onPrimaryColor }]}>
          + {t.trips.addTrip}
        </ThemedText>
      </Pressable>

      <FlatList
        data={trips}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 16 }]}
        ListEmptyComponent={
          <ThemedText style={styles.empty}>{t.trips.empty}</ThemedText>
        }
        renderItem={({ item }) => (
          <View style={[styles.card, { backgroundColor: cardColor, borderColor }]}>
            <View style={styles.cardRow}>
              <ThemedText type="defaultSemiBold" style={styles.cardName}>
                {item.name}
              </ThemedText>
              {item.is_active === 1 && (
                <View style={[styles.activeBadge, { backgroundColor: primaryColor }]}>
                  <ThemedText style={[styles.activeBadgeText, { color: onPrimaryColor }]}>
                    {t.trips.activeLabel}
                  </ThemedText>
                </View>
              )}
            </View>
            <ThemedText style={styles.cardMeta}>
              {t.trips.distanceLabel}: {formatDistance(item.distance_m)}
              {'  ·  '}
              {t.trips.startLabel}: {formatDate(item.started_at)}
            </ThemedText>
            <View style={styles.cardActions}>
              {item.is_active === 1 ? (
                <Pressable
                  style={[styles.actionButton, { borderColor: dangerColor }]}
                  onPress={() => handleEnd(item)}>
                  <ThemedText style={[styles.actionText, { color: dangerColor }]}>
                    {t.trips.endTrip}
                  </ThemedText>
                </Pressable>
              ) : (
                <Pressable
                  style={[styles.actionButton, { borderColor: primaryColor }]}
                  onPress={() => handleStart(item)}>
                  <ThemedText style={[styles.actionText, { color: primaryColor }]}>
                    {t.trips.startTrip}
                  </ThemedText>
                </Pressable>
              )}
              <Pressable
                style={[styles.actionButton, { borderColor: dangerColor }]}
                onPress={() => handleDelete(item)}>
                <ThemedText style={[styles.actionText, { color: dangerColor }]}>
                  {t.common.delete}
                </ThemedText>
              </Pressable>
            </View>
          </View>
        )}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  subtitle: { opacity: 0.6, fontSize: 13, marginTop: 2 },
  addButton: {
    marginHorizontal: 16,
    marginVertical: 12,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  addButtonText: { fontWeight: '600', fontSize: 15 },
  list: { paddingHorizontal: 16, gap: 10 },
  empty: { opacity: 0.5, textAlign: 'center', marginTop: 40 },
  card: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardName: { flex: 1 },
  activeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  activeBadgeText: { fontSize: 11, fontWeight: '600' },
  cardMeta: { fontSize: 12, opacity: 0.6 },
  cardActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  actionButton: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  actionText: { fontSize: 13, fontWeight: '500' },
});
