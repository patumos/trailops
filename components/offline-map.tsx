import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import MapLibreGL from '@maplibre/maplibre-react-native';
import * as FileSystem from 'expo-file-system';

import { ThemedText } from '@/components/themed-text';
import { useLocale } from '@/lib/i18n/locale-provider';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useOfflineMode } from '@/lib/app/offline-mode';

type OfflineMapProps = {
  latitude: number;
  longitude: number;
  height?: number;
  title?: string;
  onCenterChange?: (coords: { latitude: number; longitude: number }) => void;
  markers?: { latitude: number; longitude: number; variant?: 'site' | 'user' }[];
  polyline?: { latitude: number; longitude: number }[];
  heading?: number | null;
  autoDownload?: boolean;
};

const DEFAULT_STYLE_URL =
  process.env.EXPO_PUBLIC_MAP_STYLE_URL ??
  process.env.EXPO_PUBLIC_MAPTILER_STYLE_URL ??
  '';

export function OfflineMap({
  latitude,
  longitude,
  height,
  title,
  onCenterChange,
  markers,
  polyline,
  heading,
  autoDownload = false,
}: OfflineMapProps) {
  const { t } = useLocale();
  const tintColor = useThemeColor({}, 'tabIconDefault');
  const primaryColor = useThemeColor({}, 'primary');
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');
  const buttonColor = useThemeColor({}, 'button');
  const { enabled: offlineMode } = useOfflineMode();
  const [downloading, setDownloading] = useState(false);
  const [packReady, setPackReady] = useState(false);

  const [centerCoord, setCenterCoord] = useState<[number, number]>([longitude, latitude]);
  const styleUrl = DEFAULT_STYLE_URL;
  const mapSupported = Platform.OS !== 'web' && Boolean(styleUrl);
  const [zoomLevel, setZoomLevel] = useState(17);
  const [snapshotUri, setSnapshotUri] = useState<string | null>(null);
  const [snapshotLoading, setSnapshotLoading] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const dragStartRef = useRef<[number, number]>([longitude, latitude]);
  const snapshotTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [frameSize, setFrameSize] = useState({ width: 0, height: 0 });
  const autoDownloadRef = useRef<string | null>(null);
  const lastSnapshotRef = useRef<string | null>(null);

  useEffect(() => {
    setCenterCoord([longitude, latitude]);
  }, [latitude, longitude]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (typeof (MapLibreGL as { setTelemetryEnabled?: (enabled: boolean) => void }).setTelemetryEnabled === 'function') {
      (MapLibreGL as { setTelemetryEnabled: (enabled: boolean) => void }).setTelemetryEnabled(false);
    }
  }, []);

  const handleDownload = useCallback(async () => {
    if (!styleUrl) return;
    const name = `offline_${latitude.toFixed(4)}_${longitude.toFixed(4)}`;
    if (autoDownloadRef.current === name) return;
    setPackReady(false);
    autoDownloadRef.current = name;
    const existing = await MapLibreGL.offlineManager.getPack(name);
    if (existing) {
      setPackReady(true);
      Alert.alert(t.common.offlineMapExistsTitle, t.common.offlineMapExistsBody);
      return;
    }
    const bounds: [[number, number], [number, number]] = [
      [longitude - 0.05, latitude - 0.05],
      [longitude + 0.05, latitude + 0.05],
    ];
    setDownloading(true);
    try {
      await MapLibreGL.offlineManager.createPack(
        {
          name,
          styleURL: styleUrl,
          minZoom: 10,
          maxZoom: 16,
          bounds,
          metadata: {
            name,
            created_at: Date.now(),
          },
        },
        () => null,
        () => null
      );
      setPackReady(true);
    } finally {
      setDownloading(false);
    }
  }, [latitude, longitude, styleUrl]);

  useEffect(() => {
    if (!mapSupported || !styleUrl) return;
    const name = `offline_${latitude.toFixed(4)}_${longitude.toFixed(4)}`;
    let active = true;
    (async () => {
      try {
        const existing = await MapLibreGL.offlineManager.getPack(name);
        if (!active) return;
        setPackReady(Boolean(existing));
      } catch {
        if (!active) return;
        setPackReady(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [latitude, longitude, mapSupported, styleUrl]);

  useEffect(() => {
    if (!autoDownload || !mapSupported || offlineMode) return;
    if (!styleUrl) return;
    const name = `offline_${latitude.toFixed(4)}_${longitude.toFixed(4)}`;
    if (autoDownloadRef.current === name) return;
    (async () => {
      try {
        setDownloading(true);
        const existing = await MapLibreGL.offlineManager.getPack(name);
        if (existing) {
          setPackReady(true);
          return;
        }
        const bounds: [[number, number], [number, number]] = [
          [longitude - 0.05, latitude - 0.05],
          [longitude + 0.05, latitude + 0.05],
        ];
        await MapLibreGL.offlineManager.createPack(
          {
            name,
            styleURL: styleUrl,
            minZoom: 10,
            maxZoom: 16,
            bounds,
            metadata: {
              name,
              created_at: Date.now(),
              auto: true,
            },
          },
          () => null,
          () => null
        );
      } catch {
        // silent for auto-download
      } finally {
        autoDownloadRef.current = name;
        setPackReady(true);
        setDownloading(false);
      }
    })();
  }, [autoDownload, latitude, longitude, mapSupported, offlineMode, styleUrl]);

  if (!mapSupported) {
    return (
      <View style={[styles.fallback, { backgroundColor: cardColor, borderColor }]}>
        {title ? <ThemedText type="defaultSemiBold">{title}</ThemedText> : null}
        <ThemedText>{t.common.offlineMapUnavailable}</ThemedText>
      </View>
    );
  }

  const takeSnapshot = useCallback(async () => {
    if (!styleUrl) return;
    setSnapshotLoading(true);
    try {
      const width = frameSize.width ? Math.round(frameSize.width) : 900;
      const height = frameSize.height ? Math.round(frameSize.height) : 900;
      const uri = await MapLibreGL.snapshotManager.takeSnap({
        centerCoordinate: centerCoord,
        zoomLevel,
        width,
        height,
        writeToDisk: true,
        styleURL: styleUrl,
      });
      setSnapshotUri(uri);
      lastSnapshotRef.current = uri;
      const cachePath = snapshotCachePath(centerCoord[1], centerCoord[0], zoomLevel);
      if (cachePath) {
        try {
          await FileSystem.copyAsync({ from: uri, to: cachePath });
        } catch {
          // ignore cache write failures
        }
      }
      const lastPath = lastSnapshotPath();
      if (lastPath) {
        try {
          await FileSystem.copyAsync({ from: uri, to: lastPath });
        } catch {
          // ignore cache write failures
        }
      }
    } catch {
      setSnapshotUri(lastSnapshotRef.current);
    } finally {
      setSnapshotLoading(false);
    }
  }, [centerCoord, styleUrl, zoomLevel, frameSize.height, frameSize.width]);

  const scheduleSnapshot = useCallback(() => {
    if (!mapSupported || offlineMode) return;
    if (snapshotTimer.current) {
      clearTimeout(snapshotTimer.current);
    }
    snapshotTimer.current = setTimeout(() => {
      takeSnapshot().catch(() => null);
    }, 250);
  }, [mapSupported, offlineMode, takeSnapshot]);

  useEffect(() => {
    scheduleSnapshot();
    return () => {
      if (snapshotTimer.current) clearTimeout(snapshotTimer.current);
    };
  }, [zoomLevel, centerCoord, scheduleSnapshot]);

  useEffect(() => {
    if (!styleUrl) return;
    const cachePath = snapshotCachePath(centerCoord[1], centerCoord[0], zoomLevel);
    if (!cachePath) return;
    let active = true;
    (async () => {
      try {
        const info = await FileSystem.getInfoAsync(cachePath);
        if (!active) return;
        if (info.exists && info.uri) {
          setSnapshotUri(info.uri);
          lastSnapshotRef.current = info.uri;
        } else {
          const lastPath = lastSnapshotPath();
          if (!lastPath) return;
          const lastInfo = await FileSystem.getInfoAsync(lastPath);
          if (lastInfo.exists && lastInfo.uri) {
            setSnapshotUri(lastInfo.uri);
            lastSnapshotRef.current = lastInfo.uri;
          }
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      active = false;
    };
  }, [centerCoord, zoomLevel, styleUrl]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          dragStartRef.current = centerCoord;
          setDragOffset({ x: 0, y: 0 });
        },
        onPanResponderMove: (_, gesture) => {
          setDragOffset({ x: gesture.dx, y: gesture.dy });
        },
        onPanResponderRelease: (_, gesture) => {
          setDragOffset({ x: 0, y: 0 });
          if (Math.abs(gesture.dx) + Math.abs(gesture.dy) < 2) return;
          const [startLng, startLat] = dragStartRef.current;
          let dragDx = gesture.dx;
          let dragDy = gesture.dy;
          if (typeof heading === 'number' && !Number.isNaN(heading)) {
            const angle = (heading * Math.PI) / 180;
            const rotatedDx = dragDx * Math.cos(angle) - dragDy * Math.sin(angle);
            const rotatedDy = dragDx * Math.sin(angle) + dragDy * Math.cos(angle);
            dragDx = rotatedDx;
            dragDy = rotatedDy;
          }
          const metersPerPixel =
            (156543.03392 * Math.cos((startLat * Math.PI) / 180)) / Math.pow(2, zoomLevel);
          const metersPerDegreeLat = 110540;
          const metersPerDegreeLng = 111320 * Math.cos((startLat * Math.PI) / 180);
          const deltaLng = (dragDx * metersPerPixel) / metersPerDegreeLng;
          const deltaLat = (dragDy * metersPerPixel) / metersPerDegreeLat;
          const nextLat = clampLat(startLat + deltaLat);
          const nextLng = wrapLng(startLng - deltaLng);
          setCenterCoord([nextLng, nextLat]);
          if (onCenterChange) {
            onCenterChange({ latitude: nextLat, longitude: nextLng });
          }
        },
      }),
    [centerCoord, zoomLevel, onCenterChange]
  );

  const mapMarkers =
    markers && markers.length
      ? markers
      : [{ latitude: centerCoord[1], longitude: centerCoord[0], variant: 'site' as const }];

  const safeHeading =
    typeof heading === 'number' && !Number.isNaN(heading) ? heading : 0;
  const headingRadians = (safeHeading * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(headingRadians));
  const absSin = Math.abs(Math.sin(headingRadians));
  const frameRatio =
    frameSize.width && frameSize.height ? frameSize.width / frameSize.height : 1;
  const scaleToFill = frameSize.width && frameSize.height
    ? Math.max(
        1,
        Math.max(absCos + absSin * (1 / frameRatio), absSin + absCos * (1 / frameRatio))
      )
    : 1;

  const pixelsForMarker = (markerLat: number, markerLng: number) => {
    const [centerLng, centerLat] = centerCoord;
    const metersPerPixel =
      (156543.03392 * Math.cos((centerLat * Math.PI) / 180)) / Math.pow(2, zoomLevel);
    const metersPerDegreeLat = 110540;
    const metersPerDegreeLng = 111320 * Math.cos((centerLat * Math.PI) / 180);
    const deltaLng = markerLng - centerLng;
    const deltaLat = markerLat - centerLat;
    const dx = (deltaLng * metersPerDegreeLng) / metersPerPixel;
    const dy = -(deltaLat * metersPerDegreeLat) / metersPerPixel;
    return { dx, dy };
  };

  return (
    <View style={[styles.container, { backgroundColor: cardColor, borderColor }, height ? { height } : styles.full]}>
      {title ? <ThemedText type="defaultSemiBold">{title}</ThemedText> : null}
      <View
        style={styles.mapFrame}
        onLayout={(event) => {
          const { width, height: frameHeight } = event.nativeEvent.layout;
          setFrameSize({ width, height: frameHeight });
        }}
        {...panResponder.panHandlers}
      >
        <View
          style={[
            styles.dragLayer,
            { transform: [{ translateX: dragOffset.x }, { translateY: dragOffset.y }] },
          ]}
        >
          <View
            style={[
              styles.rotateLayer,
              { transform: [{ rotateZ: `${-safeHeading}deg` }, { scale: scaleToFill }] },
            ]}
          >
            {snapshotLoading ? (
              <View style={styles.snapshotLoading}>
                <ActivityIndicator color={tintColor} />
              </View>
            ) : snapshotUri ? (
              <Image source={{ uri: snapshotUri }} style={styles.map} contentFit="cover" />
            ) : (
              <View style={styles.snapshotLoading}>
                <ThemedText>{offlineMode ? t.common.offlineModeEmpty : t.common.snapshotFailed}</ThemedText>
              </View>
            )}
            <View style={styles.markerOverlay}>
              {polyline && polyline.length >= 2 && frameSize.width && frameSize.height
                ? polyline.slice(0, -1).map((pt, i) => {
                    const next = polyline[i + 1];
                    const { dx: x1, dy: y1 } = pixelsForMarker(pt.latitude, pt.longitude);
                    const { dx: x2, dy: y2 } = pixelsForMarker(next.latitude, next.longitude);
                    const cx = frameSize.width / 2 + (x1 + x2) / 2;
                    const cy = frameSize.height / 2 + (y1 + y2) / 2;
                    const segLen = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
                    const angle = Math.atan2(y2 - y1, x2 - x1) * (180 / Math.PI);
                    return (
                      <View
                        key={`seg-${i}`}
                        style={{
                          position: 'absolute',
                          left: cx - segLen / 2,
                          top: cy - 1.5,
                          width: segLen,
                          height: 3,
                          backgroundColor: primaryColor,
                          opacity: 0.75,
                          borderRadius: 2,
                          transform: [{ rotate: `${angle}deg` }],
                        }}
                      />
                    );
                  })
                : null}
              {frameSize.width && frameSize.height
                ? mapMarkers.map((marker, index) => {
                    const { dx, dy } = pixelsForMarker(marker.latitude, marker.longitude);
                    const left = frameSize.width / 2 + dx;
                    const top = frameSize.height / 2 + dy;
                    const variant = marker.variant ?? 'site';
                    return (
                      <View
                        key={`${marker.latitude}-${marker.longitude}-${index}`}
                        style={[
                          styles.markerWrap,
                          { left, top },
                          variant === 'user' ? styles.markerUserWrap : null,
                        ]}
                      >
                    {variant === 'user' ? (
                      <View style={styles.userMarkerWrap}>
                        <View style={[styles.userRing, { borderColor: primaryColor }]}>
                          <View style={[styles.userDot, { backgroundColor: primaryColor }]} />
                        </View>
                      </View>
                    ) : (
                        <View style={[styles.siteMarker, { borderColor: tintColor }]}>
                          <View style={[styles.siteMarkerInner, { backgroundColor: tintColor }]} />
                        </View>
                      )}
                      </View>
                    );
                  })
                : null}
            </View>
          </View>
        </View>
        <View style={[styles.compass, { backgroundColor: cardColor, borderColor }]}>
          <View
            style={[
              styles.compassInner,
              typeof heading === 'number' && !Number.isNaN(heading)
                ? { transform: [{ rotateZ: `${heading}deg` }] }
                : null,
            ]}
          >
            <ThemedText style={styles.compassLabel} type="defaultSemiBold">N</ThemedText>
            <ThemedText style={[styles.compassLabel, styles.compassEast]}>E</ThemedText>
            <ThemedText style={[styles.compassLabel, styles.compassSouth]}>S</ThemedText>
            <ThemedText style={[styles.compassLabel, styles.compassWest]}>W</ThemedText>
          </View>
        </View>
        <View style={[styles.legend, { backgroundColor: cardColor, borderColor }]}>
          <View style={styles.legendRow}>
            <View style={[styles.siteMarker, styles.legendMarker, { borderColor: tintColor }]}>
              <View style={[styles.siteMarkerInner, { backgroundColor: tintColor }]} />
            </View>
            <ThemedText style={styles.legendText}>{t.common.siteMarker}</ThemedText>
          </View>
          <View style={styles.legendRow}>
            <View style={[styles.userRing, styles.legendMarker, { borderColor: primaryColor }]}>
              <View style={[styles.userDot, { backgroundColor: primaryColor }]} />
            </View>
            <ThemedText style={styles.legendText}>{t.common.userMarker}</ThemedText>
          </View>
        </View>
        <View style={styles.zoomControls}>
          <Pressable
            style={[styles.zoomButton, { backgroundColor: buttonColor }]}
            onPress={() =>
              setZoomLevel((prev) => {
                const next = Math.min(prev + 1, 18);
                return next;
              })
            }
          >
            <ThemedText type="defaultSemiBold">+</ThemedText>
          </Pressable>
          <Pressable
            style={[styles.zoomButton, { backgroundColor: buttonColor }]}
            onPress={() =>
              setZoomLevel((prev) => {
                const next = Math.max(prev - 1, 4);
                return next;
              })
            }
          >
            <ThemedText type="defaultSemiBold">−</ThemedText>
          </Pressable>
        </View>
        <Pressable
          style={[styles.downloadButton, { backgroundColor: buttonColor }]}
          onPress={handleDownload}
          disabled={downloading || packReady || offlineMode}
        >
          {downloading ? (
            <ActivityIndicator color={tintColor} />
          ) : (
            <ThemedText type="defaultSemiBold">
              {packReady ? t.common.offlineReady : t.common.downloadOfflineMap}
            </ThemedText>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  mapFrame: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  dragLayer: {
    flex: 1,
  },
  rotateLayer: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  snapshotLoading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  markerWrap: {
    position: 'absolute',
    transform: [{ translateX: -14 }, { translateY: -14 }],
  },
  markerUserWrap: {
    transform: [{ translateX: -12 }, { translateY: -12 }],
  },
  siteMarker: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '45deg' }],
  },
  siteMarkerInner: {
    width: 8,
    height: 8,
    borderRadius: 999,
    transform: [{ rotate: '-45deg' }],
  },
  userRing: {
    width: 20,
    height: 20,
    borderRadius: 999,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  userDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  userMarkerWrap: {
    alignItems: 'center',
  },
  compass: {
    position: 'absolute',
    right: 12,
    top: 12,
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  compassInner: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compassLabel: {
    position: 'absolute',
    fontSize: 12,
  },
  compassEast: {
    right: 6,
  },
  compassWest: {
    left: 6,
  },
  compassSouth: {
    bottom: 6,
  },
  legend: {
    position: 'absolute',
    left: 12,
    top: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  legendMarker: {
    width: 18,
    height: 18,
  },
  legendText: {
    fontSize: 12,
  },
  downloadButton: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  zoomControls: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    gap: 8,
  },
  zoomButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallback: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  full: {
    flex: 1,
  },
});

function clampLat(value: number) {
  return Math.max(-85, Math.min(85, value));
}

function wrapLng(value: number) {
  let result = value;
  if (result > 180) result -= 360;
  if (result < -180) result += 360;
  return result;
}

function snapshotCachePath(lat: number, lng: number, zoom: number) {
  if (!FileSystem.cacheDirectory) return null;
  const latKey = lat.toFixed(4);
  const lngKey = lng.toFixed(4);
  const zoomKey = Math.round(zoom);
  return `${FileSystem.cacheDirectory}map_snapshot_${latKey}_${lngKey}_z${zoomKey}.png`;
}

function lastSnapshotPath() {
  if (!FileSystem.cacheDirectory) return null;
  return `${FileSystem.cacheDirectory}map_snapshot_last.png`;
}
