import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';

import { OfflineMap } from '@/components/offline-map';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useDatabase } from '@/lib/db/provider';
import { getActiveTrip, insertTrackPoint, listTrackPoints } from '@/lib/db/repository';
import type { TripRecord } from '@/lib/db/types';
import { useLocale } from '@/lib/i18n/locale-provider';
import { useThemeColor } from '@/hooks/use-theme-color';

const DEFAULT_COORDS = { latitude: 35.6762, longitude: 139.6503 };

type LatLng = { latitude: number; longitude: number };

export default function MapScreen() {
  const { t } = useLocale();
  const insets = useSafeAreaInsets();
  const { db, ready } = useDatabase();
  const primaryColor = useThemeColor({}, 'primary');
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');

  const [coords, setCoords] = useState(DEFAULT_COORDS);
  const [activeTrip, setActiveTrip] = useState<TripRecord | null>(null);
  const [tracking, setTracking] = useState(false);
  const [trackPoints, setTrackPoints] = useState<LatLng[]>([]);
  const [permissionDenied, setPermissionDenied] = useState(false);

  const activeTripRef = useRef<TripRecord | null>(null);

  const loadActiveTrip = useCallback(async () => {
    if (!db) return;
    const trip = await getActiveTrip(db);
    setActiveTrip(trip ?? null);
    activeTripRef.current = trip ?? null;
  }, [db]);

  useEffect(() => {
    if (ready) loadActiveTrip();
  }, [ready, loadActiveTrip]);

  // Load existing track points when active trip changes
  useEffect(() => {
    if (!activeTrip || !db) {
      setTrackPoints([]);
      return;
    }
    listTrackPoints(db, activeTrip.id).then((pts) => {
      setTrackPoints(pts.map((p) => ({ latitude: p.lat, longitude: p.lng })));
    });
  }, [activeTrip, db]);

  // Start location subscription while a trip is active
  useEffect(() => {
    let sub: Location.LocationSubscription | null = null;
    if (!activeTrip || !db) return;

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setPermissionDenied(true);
        return;
      }
      setPermissionDenied(false);

      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 5000, distanceInterval: 5 },
        (loc) => {
          const next: LatLng = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
          setCoords(next);
          setTrackPoints((prev) => [...prev, next]);
          if (!activeTripRef.current || !db) return;
          insertTrackPoint(db, {
            trip_id: activeTripRef.current.id,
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

      {permissionDenied && !tracking ? (
        <View style={[styles.permissionBanner, { backgroundColor: cardColor, borderColor }]}>
          <ThemedText type="defaultSemiBold">{t.common.locationPermission}</ThemedText>
          <ThemedText style={styles.permissionBody}>{t.common.locationPermissionBody}</ThemedText>
          <Pressable
            style={[styles.permissionButton, { borderColor: primaryColor }]}
            onPress={() => Linking.openSettings()}
          >
            <ThemedText style={[styles.permissionButtonText, { color: primaryColor }]}>
              {t.common.openSettings}
            </ThemedText>
          </Pressable>
        </View>
      ) : null}

      <OfflineMap
        latitude={coords.latitude}
        longitude={coords.longitude}
        height={undefined}
        markers={[{ latitude: coords.latitude, longitude: coords.longitude, variant: 'user' }]}
        polyline={trackPoints.length >= 2 ? trackPoints : undefined}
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
  permissionBanner: {
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
  },
  permissionBody: { fontSize: 13, opacity: 0.7 },
  permissionButton: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  permissionButtonText: { fontWeight: '600', fontSize: 13 },
});
