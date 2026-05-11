import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';

import { OfflineMap } from '@/components/offline-map';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useDatabase } from '@/lib/db/provider';
import { getActiveTrip, insertTrackPoint } from '@/lib/db/repository';
import type { TripRecord } from '@/lib/db/types';
import { useLocale } from '@/lib/i18n/locale-provider';
import { useThemeColor } from '@/hooks/use-theme-color';

const DEFAULT_COORDS = { latitude: 35.6762, longitude: 139.6503 };

export default function MapScreen() {
  const { t } = useLocale();
  const insets = useSafeAreaInsets();
  const { db, ready } = useDatabase();
  const primaryColor = useThemeColor({}, 'primary');

  const [coords, setCoords] = useState(DEFAULT_COORDS);
  const [activeTrip, setActiveTrip] = useState<TripRecord | null>(null);
  const [tracking, setTracking] = useState(false);
  const watchRef = { current: null as Location.LocationSubscription | null };

  const loadActiveTrip = useCallback(async () => {
    if (!db) return;
    const trip = await getActiveTrip(db);
    setActiveTrip(trip ?? null);
  }, [db]);

  useEffect(() => {
    if (ready) loadActiveTrip();
  }, [ready, loadActiveTrip]);

  useEffect(() => {
    let sub: Location.LocationSubscription | null = null;
    if (!activeTrip || !db) return;

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;

      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 5000, distanceInterval: 5 },
        (loc) => {
          const next = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
          setCoords(next);
          insertTrackPoint(db, {
            trip_id: activeTrip.id,
            lat: loc.coords.latitude,
            lng: loc.coords.longitude,
            altitude_m: loc.coords.altitude ?? null,
            accuracy_m: loc.coords.accuracy ?? null,
            heading: loc.coords.heading ?? null,
            speed_mps: loc.coords.speed ?? null,
            recorded_at: loc.timestamp,
          });
        }
      );
      setTracking(true);
    })();

    return () => {
      sub?.remove();
      setTracking(false);
    };
  }, [activeTrip, db]);

  return (
    <ThemedView style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <ThemedText type="title">{t.tabs.map}</ThemedText>
        {activeTrip ? (
          <ThemedText style={[styles.trackingBadge, { color: primaryColor }]}>
            {tracking ? '● ' : ''}{activeTrip.name}
          </ThemedText>
        ) : (
          <ThemedText style={styles.noTrip}>{t.trips.empty}</ThemedText>
        )}
      </View>
      <OfflineMap
        latitude={coords.latitude}
        longitude={coords.longitude}
        height={undefined}
        markers={[{ latitude: coords.latitude, longitude: coords.longitude, variant: 'user' }]}
        autoDownload={false}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingBottom: 8 },
  trackingBadge: { fontSize: 13, fontWeight: '600', marginTop: 2 },
  noTrip: { fontSize: 13, opacity: 0.5, marginTop: 2 },
});
