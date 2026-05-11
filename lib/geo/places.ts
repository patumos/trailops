import { useEffect, useMemo, useState } from 'react';

export type PlaceRecord = {
  name: string;
  lat: number;
  lng: number;
  country?: string;
  iso?: string;
  pop?: number;
};

function loadPlacesData(data: unknown) {
  return Array.isArray(data) ? (data as PlaceRecord[]) : [];
}

export function useOfflinePlaces() {
  const [places, setPlaces] = useState<PlaceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = loadPlacesData(require('../../assets/data/places.json'));
        if (!cancelled) {
          if (data.length > 0) {
            setPlaces(data);
          } else {
            const fallback = loadPlacesData(require('../../assets/data/places.sample.json'));
            setPlaces(fallback);
          }
        }
      } catch {
        try {
          const data = loadPlacesData(require('../../assets/data/places.sample.json'));
          if (!cancelled) setPlaces(data);
        } catch {
          if (!cancelled) setPlaces([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return { places, loading };
}

export function filterPlaces(places: PlaceRecord[], query: string, limit = 8) {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const matches = places.filter((place) => {
    const name = place.name?.toLowerCase() ?? '';
    const country = place.country?.toLowerCase() ?? '';
    const iso = place.iso?.toLowerCase() ?? '';
    return name.includes(needle) || country.includes(needle) || iso.includes(needle);
  });
  return matches
    .sort((a, b) => (b.pop ?? 0) - (a.pop ?? 0))
    .slice(0, limit);
}
