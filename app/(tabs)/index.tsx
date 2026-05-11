import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormField } from '@/components/form-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useDatabase } from '@/lib/db/provider';
import {
  createTrip,
  deleteTrip,
  endTrip,
  listTrips,
  startTrip,
  updateTrip,
} from '@/lib/db/repository';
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
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  const load = useCallback(async () => {
    if (!db) return;
    setTrips(await listTrips(db));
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
        setCreating(true);
        await createTrip(db, { name: name.trim() });
        await load();
        setCreating(false);
      },
      'plain-text'
    );
  }, [db, load, t]);

  const handleStart = useCallback(
    async (trip: TripRecord) => {
      if (!db) return;
      setBusyId(trip.id);
      await startTrip(db, trip.id);
      await load();
      setBusyId(null);
    },
    [db, load]
  );

  const handleEnd = useCallback(
    async (trip: TripRecord) => {
      if (!db) return;
      setBusyId(trip.id);
      await endTrip(db, trip.id);
      await load();
      setBusyId(null);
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
            setBusyId(trip.id);
            await deleteTrip(db, trip.id);
            setBusyId(null);
            await load();
          },
        },
      ]);
    },
    [db, load, t]
  );

  const startEdit = useCallback((trip: TripRecord) => {
    setEditingId(trip.id);
    setEditName(trip.name);
    setEditDesc(trip.description ?? '');
  }, []);

  const handleEditSave = useCallback(async () => {
    if (!db || !editingId || !editName.trim()) return;
    setEditSaving(true);
    await updateTrip(db, editingId, {
      name: editName.trim(),
      description: editDesc.trim() || null,
    });
    setEditingId(null);
    await load();
    setEditSaving(false);
  }, [db, editingId, editName, editDesc, load]);

  return (
    <ThemedView style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <ThemedText type="title">{t.trips.title}</ThemedText>
        <ThemedText style={styles.subtitle}>{t.trips.subtitle}</ThemedText>
      </View>

      <Pressable
        style={[styles.addButton, { backgroundColor: primaryColor }, creating && styles.disabled]}
        onPress={handleCreate}
        disabled={creating}
      >
        <ThemedText style={[styles.addButtonText, { color: onPrimaryColor }]}>
          {creating ? t.trips.saving : `+ ${t.trips.addTrip}`}
        </ThemedText>
      </Pressable>

      <FlatList
        data={trips}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 16 }]}
        ListEmptyComponent={
          <ThemedText style={styles.empty}>{t.trips.empty}</ThemedText>
        }
        renderItem={({ item }) => {
          const isBusy = busyId === item.id;
          const isEditing = editingId === item.id;

          return (
            <View style={[styles.card, { backgroundColor: cardColor, borderColor }]}>
              {isEditing ? (
                <View style={styles.editForm}>
                  <FormField
                    label={t.trips.name}
                    value={editName}
                    onChangeText={setEditName}
                    placeholder={t.trips.namePlaceholder}
                  />
                  <FormField
                    label={t.trips.description}
                    value={editDesc}
                    onChangeText={setEditDesc}
                    placeholder={t.trips.descriptionPlaceholder}
                    multiline
                  />
                  <View style={styles.cardActions}>
                    <Pressable
                      style={[styles.actionButton, { borderColor: primaryColor }, (!editName.trim() || editSaving) && styles.disabled]}
                      onPress={handleEditSave}
                      disabled={!editName.trim() || editSaving}
                    >
                      <ThemedText style={[styles.actionText, { color: primaryColor }]}>
                        {editSaving ? t.trips.saving : t.common.saveChanges}
                      </ThemedText>
                    </Pressable>
                    <Pressable
                      style={[styles.actionButton, { borderColor }]}
                      onPress={() => setEditingId(null)}
                      disabled={editSaving}
                    >
                      <ThemedText style={styles.actionText}>{t.common.cancelEdit}</ThemedText>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <>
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
                  {item.description ? (
                    <ThemedText style={styles.description}>{item.description}</ThemedText>
                  ) : null}
                  <ThemedText style={styles.cardMeta}>
                    {t.trips.distanceLabel}: {formatDistance(item.distance_m)}
                    {'  ·  '}
                    {t.trips.startLabel}: {formatDate(item.started_at)}
                  </ThemedText>
                  <View style={styles.cardActions}>
                    <Pressable
                      style={[styles.actionButton, { borderColor: primaryColor }, isBusy && styles.disabled]}
                      onPress={() => startEdit(item)}
                      disabled={isBusy}
                    >
                      <ThemedText style={[styles.actionText, { color: primaryColor }]}>
                        {t.common.edit}
                      </ThemedText>
                    </Pressable>
                    {item.is_active === 1 ? (
                      <Pressable
                        style={[styles.actionButton, { borderColor: dangerColor }, isBusy && styles.disabled]}
                        onPress={() => handleEnd(item)}
                        disabled={isBusy}
                      >
                        <ThemedText style={[styles.actionText, { color: dangerColor }]}>
                          {isBusy ? '…' : t.trips.endTrip}
                        </ThemedText>
                      </Pressable>
                    ) : (
                      <Pressable
                        style={[styles.actionButton, { borderColor: primaryColor }, isBusy && styles.disabled]}
                        onPress={() => handleStart(item)}
                        disabled={isBusy}
                      >
                        <ThemedText style={[styles.actionText, { color: primaryColor }]}>
                          {isBusy ? '…' : t.trips.startTrip}
                        </ThemedText>
                      </Pressable>
                    )}
                    <Pressable
                      style={[styles.actionButton, { borderColor: dangerColor }, isBusy && styles.disabled]}
                      onPress={() => handleDelete(item)}
                      disabled={isBusy}
                    >
                      <ThemedText style={[styles.actionText, { color: dangerColor }]}>
                        {t.common.delete}
                      </ThemedText>
                    </Pressable>
                  </View>
                </>
              )}
            </View>
          );
        }}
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
  disabled: { opacity: 0.5 },
  list: { paddingHorizontal: 16, gap: 10 },
  empty: { opacity: 0.5, textAlign: 'center', marginTop: 40 },
  card: { borderRadius: 10, borderWidth: 1, padding: 14, gap: 6 },
  editForm: { gap: 10 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardName: { flex: 1 },
  description: { fontSize: 13, opacity: 0.7 },
  activeBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12 },
  activeBadgeText: { fontSize: 11, fontWeight: '600' },
  cardMeta: { fontSize: 12, opacity: 0.6 },
  cardActions: { flexDirection: 'row', gap: 8, marginTop: 4, flexWrap: 'wrap' },
  actionButton: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  actionText: { fontSize: 13, fontWeight: '500' },
});
