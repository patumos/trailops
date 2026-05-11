import { Pressable, StyleSheet, View } from 'react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OfflineMap } from '@/components/offline-map';
import { ThemedText } from '@/components/themed-text';
import { FormField } from '@/components/form-field';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useLocale } from '@/lib/i18n/locale-provider';
import { useMapOverlay } from '@/lib/map/overlay-context';
import { filterPlaces, useOfflinePlaces } from '@/lib/geo/places';
import * as Location from 'expo-location';
import { IconSymbol } from '@/components/ui/icon-symbol';

export function MapOverlay() {
  const { t } = useLocale();
  const {
    visible,
    latitude,
    longitude,
    title,
    onChange,
    closeMap,
    setCoords,
    requireConfirm,
    showUserLocation,
  } = useMapOverlay();
  const insets = useSafeAreaInsets();
  const cardColor = useThemeColor({}, 'card');
  const buttonColor = useThemeColor({}, 'button');
  const primaryColor = useThemeColor({}, 'primary');
  const primaryText = useThemeColor({}, 'onPrimary');
  const { places, loading } = useOfflinePlaces();
  const [query, setQuery] = useState('');
  const [showResults, setShowResults] = useState(false);
  const [userCoords, setUserCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [headingLocked, setHeadingLocked] = useState(false);
  const watchRef = useRef<Location.LocationSubscription | null>(null);
  const headingRef = useRef<Location.LocationSubscription | null>(null);
  const headingLockedRef = useRef(false);
  const lastHeadingRef = useRef<{ value: number; ts: number } | null>(null);
  const updateHeading = useCallback(
    (value: number | null | undefined) =>
      updateHeadingValue(value, lastHeadingRef, setHeading),
    []
  );
  const lastCoordsRef = useRef<{ latitude: number; longitude: number } | null>(null);

  useEffect(() => {
    if (visible) {
      setQuery('');
      setShowResults(false);
      setUserCoords(null);
      setHeading(null);
      setHeadingLocked(false);
      headingLockedRef.current = false;
    }
  }, [visible]);

  useEffect(() => {
    headingLockedRef.current = headingLocked;
  }, [headingLocked]);

  useEffect(() => {
    if (!visible || !showUserLocation) return;
    let active = true;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      try {
        const position = await Location.getCurrentPositionAsync({});
        if (!active) return;
        const nextCoords = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        setUserCoords(nextCoords);
        lastCoordsRef.current = nextCoords;
        if (!headingLockedRef.current) {
          updateHeading(position.coords.heading);
        }
        watchRef.current?.remove();
        headingRef.current?.remove();
        watchRef.current = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            distanceInterval: 3,
          },
          (update) => {
            const nextCoords = {
              latitude: update.coords.latitude,
              longitude: update.coords.longitude,
            };
            const prev = lastCoordsRef.current;
            setUserCoords(nextCoords);
            lastCoordsRef.current = nextCoords;
          }
        );
        headingRef.current = await Location.watchHeadingAsync((headingEvent) => {
          const nextHeading =
            typeof headingEvent.trueHeading === 'number' && !Number.isNaN(headingEvent.trueHeading)
              ? headingEvent.trueHeading
              : headingEvent.magHeading;
          if (!headingLockedRef.current) {
            updateHeading(nextHeading);
          }
        });
      } catch {
        if (!active) return;
        setUserCoords(null);
      }
    })();
    return () => {
      active = false;
      watchRef.current?.remove();
      watchRef.current = null;
      headingRef.current?.remove();
      headingRef.current = null;
    };
  }, [visible, showUserLocation]);

  const hasCoords = Number.isFinite(latitude) && Number.isFinite(longitude);
  const distanceKm =
    userCoords && hasCoords
      ? haversineDistance(
          userCoords.latitude,
          userCoords.longitude,
          latitude,
          longitude
        ) / 1000
      : null;
  const containerStyle = [
    styles.overlay,
    visible ? styles.overlayVisible : styles.overlayHidden,
  ];

  return (
    <View style={containerStyle} pointerEvents={visible ? 'auto' : 'none'}>
      <View style={[styles.panel, { backgroundColor: cardColor, paddingTop: insets.top + 12 }]}>
        <View style={styles.headerRow}>
          <ThemedText type="title">{title || t.common.map}</ThemedText>
          <View style={styles.headerActions}>
            {requireConfirm ? (
              <Pressable
                style={[styles.headerButton, { backgroundColor: primaryColor }]}
                onPress={() => {
                  if (onChange) {
                    onChange({ latitude, longitude });
                  }
                  closeMap();
                }}
              >
                <ThemedText type="defaultSemiBold" style={{ color: primaryText }}>
                  {t.common.select}
                </ThemedText>
              </Pressable>
            ) : null}
            <Pressable
              style={[styles.headerButtonOutline, { borderColor: primaryColor }]}
              onPress={closeMap}
              accessibilityLabel={t.common.close}
            >
              <IconSymbol size={16} name="xmark" color={primaryColor} />
            </Pressable>
          </View>
        </View>
        <View style={styles.searchRow}>
          <View style={styles.searchField}>
        <FormField
          label={t.common.searchPlace}
          value={query}
          onChangeText={(value) => {
            setQuery(value);
            setShowResults(true);
          }}
          placeholder={t.common.searchPlacePlaceholder}
        />
          </View>
          <Pressable
            style={[styles.iconButton, { backgroundColor: buttonColor }]}
            onPress={async () => {
              const { status } = await Location.requestForegroundPermissionsAsync();
              if (status !== 'granted') {
                return;
              }
              const position = await Location.getCurrentPositionAsync({});
              const next = {
                latitude: position.coords.latitude,
                longitude: position.coords.longitude,
              };
              setUserCoords(next);
              setCoords(next);
              if (onChange) onChange(next);
            }}
            accessibilityLabel={t.common.useCurrentLocation}
          >
            <IconSymbol size={18} name="location" color="#fff" />
          </Pressable>
          <Pressable
            style={[
              styles.iconButton,
              headingLocked ? styles.iconButtonFilled : null,
              headingLocked ? { backgroundColor: primaryColor } : { backgroundColor: buttonColor },
            ]}
            onPress={() => {
              setHeadingLocked((prev) => {
                const next = !prev;
                headingLockedRef.current = next;
                if (next) {
                  setHeading(0);
                }
                return next;
              });
            }}
            accessibilityLabel={t.common.resetHeading}
          >
            <IconSymbol size={18} name="arrow.up" color={headingLocked ? primaryText : '#fff'} />
          </Pressable>
        </View>
        {showResults && query.trim() ? (
          <ThemedView style={[styles.listCard, { backgroundColor: cardColor }]}>
            {loading ? (
              <ThemedText>{t.common.loading}</ThemedText>
            ) : (
              <>
                {filterPlaces(places, query).map((place) => (
                  <Pressable
                    key={`${place.name}-${place.lat}-${place.lng}`}
                    onPress={() => {
                      setQuery(place.name);
                      setShowResults(false);
                      setCoords({ latitude: place.lat, longitude: place.lng });
                      if (onChange) {
                        onChange({ latitude: place.lat, longitude: place.lng });
                      }
                    }}
                    style={styles.listItem}
                  >
                    <ThemedText type="defaultSemiBold">{place.name}</ThemedText>
                    <ThemedText>
                      {place.country ?? ''} {place.iso ? `· ${place.iso}` : ''}
                    </ThemedText>
                  </Pressable>
                ))}
                {filterPlaces(places, query).length === 0 ? (
                  <ThemedText>{t.common.noMatches}</ThemedText>
                ) : null}
              </>
            )}
          </ThemedView>
        ) : null}
        {hasCoords ? (
          <>
            <ThemedText style={styles.coordText}>
              {t.sites.coordinates}: {latitude.toFixed(5)}, {longitude.toFixed(5)}
            </ThemedText>
            {distanceKm !== null ? (
              <ThemedText style={styles.coordText}>
                {t.common.distance}: {formatDistance(distanceKm)} km
              </ThemedText>
            ) : null}
            <OfflineMap
              latitude={latitude}
              longitude={longitude}
              height={undefined}
              autoDownload
              heading={heading}
              markers={[
                { latitude, longitude, variant: 'site' },
                ...(userCoords ? [{ latitude: userCoords.latitude, longitude: userCoords.longitude, variant: 'user' as const }] : []),
              ]}
              onCenterChange={(coords) => {
                setCoords(coords);
                if (!requireConfirm && onChange) {
                  onChange(coords);
                }
              }}
            />
          </>
        ) : (
          <ThemedText>{t.common.locationError}</ThemedText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 999,
  },
  overlayVisible: {
    opacity: 1,
  },
  overlayHidden: {
    opacity: 0,
    transform: [{ translateY: 10000 }],
  },
  panel: {
    flex: 1,
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  headerButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  headerButtonOutline: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  listCard: {
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  listItem: {
    gap: 4,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  searchField: {
    flex: 1,
  },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  iconButtonFilled: {
    borderWidth: 0,
  },
});

function haversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
) {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return 6371000 * c;
}

function formatDistance(value: number) {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function updateHeadingValue(
  nextHeading: number | null | undefined,
  lastHeadingRef: { current: { value: number; ts: number } | null },
  setHeading: (value: number | null) => void
) {
  if (typeof nextHeading !== 'number' || Number.isNaN(nextHeading)) return;
  const now = Date.now();
  const last = lastHeadingRef.current;
  if (!last || Math.abs(nextHeading - last.value) >= 5 || now - last.ts >= 1000) {
    lastHeadingRef.current = { value: nextHeading, ts: now };
    setHeading(nextHeading);
  }
}

function computeHeading(
  from: { latitude: number; longitude: number },
  to: { latitude: number; longitude: number }
) {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const toDeg = (value: number) => (value * 180) / Math.PI;
  const dLon = toRad(to.longitude - from.longitude);
  const lat1 = toRad(from.latitude);
  const lat2 = toRad(to.latitude);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  const brng = toDeg(Math.atan2(y, x));
  return (brng + 360) % 360;
}
