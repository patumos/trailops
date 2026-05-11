import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useDatabase } from '@/lib/db/provider';
import {
  createWaypoint,
  deleteWaypoint,
  getActiveTrip,
  listWaypoints,
} from '@/lib/db/repository';
import type { WaypointRecord } from '@/lib/db/types';
import { useLocale } from '@/lib/i18n/locale-provider';

export default function WaypointsScreen() {
  const { t } = useLocale();
  const insets = useSafeAreaInsets();
  const { db, ready } = useDatabase();
  const primaryColor = useThemeColor({}, 'primary');
  const onPrimaryColor = useThemeColor({}, 'onPrimary');
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');
  const dangerColor = useThemeColor({}, 'danger');

  const [waypoints, setWaypoints] = useState<WaypointRecord[]>([]);

  const load = useCallback(async () => {
    if (!db) return;
    setWaypoints(await listWaypoints(db));
  }, [db]);

  useEffect(() => {
    if (ready) load();
  }, [ready, load]);

  const handleAdd = useCallback(async () => {
    if (!db) return;
    const trip = await getActiveTrip(db);
    if (!trip) {
      Alert.alert(t.trips.title, t.trips.empty);
      return;
    }
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(t.common.locationPermission, t.common.locationPermissionBody);
      return;
    }
    const loc = await Location.getCurrentPositionAsync({});
    Alert.prompt(
      t.waypoints.createTitle,
      t.waypoints.namePlaceholder,
      async (name) => {
        if (!name?.trim()) return;
        await createWaypoint(db, {
          trip_id: trip.id,
          name: name.trim(),
          lat: loc.coords.latitude,
          lng: loc.coords.longitude,
        });
        await load();
      },
      'plain-text'
    );
  }, [db, load, t]);

  const handleDelete = useCallback(
    (wp: WaypointRecord) => {
      Alert.alert(t.waypoints.deleteTitle, t.waypoints.deleteBody, [
        { text: t.common.cancel, style: 'cancel' },
        {
          text: t.common.delete,
          style: 'destructive',
          onPress: async () => {
            if (!db) return;
            await deleteWaypoint(db, wp.id);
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
        <ThemedText type="title">{t.waypoints.title}</ThemedText>
        <ThemedText style={styles.subtitle}>{t.waypoints.subtitle}</ThemedText>
      </View>

      <Pressable
        style={[styles.addButton, { backgroundColor: primaryColor }]}
        onPress={handleAdd}>
        <ThemedText style={[styles.addButtonText, { color: onPrimaryColor }]}>
          + {t.waypoints.addWaypoint}
        </ThemedText>
      </Pressable>

      <FlatList
        data={waypoints}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 16 }]}
        ListEmptyComponent={
          <ThemedText style={styles.empty}>{t.waypoints.empty}</ThemedText>
        }
        renderItem={({ item }) => (
          <View style={[styles.card, { backgroundColor: cardColor, borderColor }]}>
            <View style={styles.cardRow}>
              <ThemedText type="defaultSemiBold" style={styles.flex}>
                {item.name}
              </ThemedText>
              <ThemedText style={[styles.category, { color: primaryColor }]}>
                {t.waypoints.categories[item.category as keyof typeof t.waypoints.categories] ??
                  item.category}
              </ThemedText>
            </View>
            <ThemedText style={styles.coords}>
              {item.lat.toFixed(5)}, {item.lng.toFixed(5)}
            </ThemedText>
            {item.note ? (
              <ThemedText style={styles.note}>{item.note}</ThemedText>
            ) : null}
            <Pressable
              style={[styles.deleteButton, { borderColor: dangerColor }]}
              onPress={() => handleDelete(item)}>
              <ThemedText style={[styles.deleteText, { color: dangerColor }]}>
                {t.common.delete}
              </ThemedText>
            </Pressable>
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
  card: { borderRadius: 10, borderWidth: 1, padding: 14, gap: 6 },
  cardRow: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  category: { fontSize: 12, fontWeight: '600' },
  coords: { fontSize: 12, opacity: 0.6 },
  note: { fontSize: 13, opacity: 0.8 },
  deleteButton: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 5, alignSelf: 'flex-start', marginTop: 4 },
  deleteText: { fontSize: 12, fontWeight: '500' },
});
