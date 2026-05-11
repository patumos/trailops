import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

type MapOverlayState = {
  visible: boolean;
  latitude: number;
  longitude: number;
  title?: string | null;
  onChange?: ((coords: { latitude: number; longitude: number }) => void) | null;
  requireConfirm?: boolean;
  showUserLocation?: boolean;
};

type MapOverlayContextValue = MapOverlayState & {
  openMap: (data: {
    latitude: number;
    longitude: number;
    title?: string;
    onChange?: (coords: { latitude: number; longitude: number }) => void;
    requireConfirm?: boolean;
    showUserLocation?: boolean;
  }) => void;
  closeMap: () => void;
  setCoords: (coords: { latitude: number; longitude: number }) => void;
};

const MapOverlayContext = createContext<MapOverlayContextValue | null>(null);

export function MapOverlayProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<MapOverlayState>({
    visible: false,
    latitude: Number.NaN,
    longitude: Number.NaN,
    title: null,
    onChange: null,
    requireConfirm: true,
    showUserLocation: false,
  });

  const openMap = useCallback(
    (data: {
      latitude: number;
      longitude: number;
      title?: string;
      onChange?: (coords: { latitude: number; longitude: number }) => void;
      requireConfirm?: boolean;
    }) => {
    setState({
      visible: true,
      latitude: data.latitude,
      longitude: data.longitude,
      title: data.title ?? null,
      onChange: data.onChange ?? null,
      requireConfirm: data.requireConfirm ?? true,
      showUserLocation: data.showUserLocation ?? false,
    });
  }, []);

  const closeMap = useCallback(() => {
    setState((prev) => ({ ...prev, visible: false, onChange: null }));
  }, []);

  const setCoords = useCallback((coords: { latitude: number; longitude: number }) => {
    setState((prev) => ({
      ...prev,
      latitude: coords.latitude,
      longitude: coords.longitude,
    }));
  }, []);

  const value = useMemo(
    () => ({
      ...state,
      openMap,
      closeMap,
      setCoords,
    }),
    [state, openMap, closeMap, setCoords]
  );

  return <MapOverlayContext.Provider value={value}>{children}</MapOverlayContext.Provider>;
}

export function useMapOverlay() {
  const context = useContext(MapOverlayContext);
  if (!context) {
    throw new Error('useMapOverlay must be used within MapOverlayProvider');
  }
  return context;
}
