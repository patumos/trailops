import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';

import { FormField } from '@/components/form-field';
import { OptionGroup } from '@/components/option-group';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useDatabase } from '@/lib/db/provider';
import {
  createWaypoint,
  deleteWaypoint,
  getActiveTrip,
  listWaypoints,
  updateWaypoint,
} from '@/lib/db/repository';
import type { WaypointCategory, WaypointRecord } from '@/lib/db/types';
import { useLocale } from '@/lib/i18n/locale-provider';

const CATEGORIES: WaypointCategory[] = [
  'trailhead', 'camp', 'water', 'hazard', 'summit', 'viewpoint', 'parking', 'other',
];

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

  // Creation form state
  const [showForm, setShowForm] = useState(false);
  const [formLoc, setFormLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState<WaypointCategory>('other');
  const [formNote, setFormNote] = useState('');
  const [formSaving, setFormSaving] = useState(false);
  const [locating, setLocating] = useState(false);

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<WaypointCategory>('other');
  const [editNote, setEditNote] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  // Per-card busy state for delete
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!db) return;
    setWaypoints(await listWaypoints(db));
  }, [db]);

  useEffect(() => {
    if (ready) load();
  }, [ready, load]);

  const categoryOptions = CATEGORIES.map((c) => ({
    value: c,
    label: t.waypoints.categories[c],
  }));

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
    setLocating(true);
    try {
      const loc = await Location.getCurrentPositionAsync({});
      setFormLoc({ lat: loc.coords.latitude, lng: loc.coords.longitude });
      setFormName('');
      setFormCategory('other');
      setFormNote('');
      setShowForm(true);
    } finally {
      setLocating(false);
    }
  }, [db, t]);

  const handleFormSave = useCallback(async () => {
    if (!db || !formLoc || !formName.trim()) return;
    const trip = await getActiveTrip(db);
    if (!trip) return;
    setFormSaving(true);
    try {
      await createWaypoint(db, {
        trip_id: trip.id,
        name: formName.trim(),
        category: formCategory,
        lat: formLoc.lat,
        lng: formLoc.lng,
        note: formNote.trim() || null,
      });
      setShowForm(false);
      await load();
    } finally {
      setFormSaving(false);
    }
  }, [db, formLoc, formName, formCategory, formNote, load]);

  const handleFormCancel = useCallback(() => {
    setShowForm(false);
  }, []);

  const startEdit = useCallback((wp: WaypointRecord) => {
    setEditingId(wp.id);
    setEditName(wp.name);
    setEditCategory(wp.category as WaypointCategory);
    setEditNote(wp.note ?? '');
  }, []);

  const handleEditSave = useCallback(async () => {
    if (!db || !editingId || !editName.trim()) return;
    setEditSaving(true);
    try {
      await updateWaypoint(db, editingId, {
        name: editName.trim(),
        category: editCategory,
        note: editNote.trim() || null,
      });
      setEditingId(null);
      await load();
    } finally {
      setEditSaving(false);
    }
  }, [db, editingId, editName, editCategory, editNote, load]);

  const handleDelete = useCallback(
    (wp: WaypointRecord) => {
      Alert.alert(t.waypoints.deleteTitle, t.waypoints.deleteBody, [
        { text: t.common.cancel, style: 'cancel' },
        {
          text: t.common.delete,
          style: 'destructive',
          onPress: async () => {
            if (!db) return;
            setDeletingId(wp.id);
            await deleteWaypoint(db, wp.id);
            setDeletingId(null);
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
        style={[styles.addButton, { backgroundColor: primaryColor }, (locating || showForm) && styles.disabled]}
        onPress={handleAdd}
        disabled={locating || showForm}
      >
        <ThemedText style={[styles.addButtonText, { color: onPrimaryColor }]}>
          {locating ? t.common.locating : `+ ${t.waypoints.addWaypoint}`}
        </ThemedText>
      </Pressable>

      {showForm ? (
        <View style={[styles.form, { backgroundColor: cardColor, borderColor }]}>
          <ThemedText type="defaultSemiBold">{t.waypoints.createTitle}</ThemedText>
          {formLoc ? (
            <ThemedText style={styles.coords}>
              {formLoc.lat.toFixed(5)}, {formLoc.lng.toFixed(5)}
            </ThemedText>
          ) : null}
          <FormField
            label={t.waypoints.name}
            value={formName}
            onChangeText={setFormName}
            placeholder={t.waypoints.namePlaceholder}
          />
          <ThemedText type="defaultSemiBold">{t.waypoints.category}</ThemedText>
          <OptionGroup
            value={formCategory}
            options={categoryOptions}
            onChange={(v) => setFormCategory(v as WaypointCategory)}
          />
          <FormField
            label={t.waypoints.note}
            value={formNote}
            onChangeText={setFormNote}
            placeholder={t.waypoints.notePlaceholder}
            multiline
          />
          <View style={styles.formActions}>
            <Pressable
              style={[styles.formButton, { backgroundColor: primaryColor }, (!formName.trim() || formSaving) && styles.disabled]}
              onPress={handleFormSave}
              disabled={!formName.trim() || formSaving}
            >
              <ThemedText style={[styles.formButtonText, { color: onPrimaryColor }]}>
                {formSaving ? t.waypoints.saving : t.common.save}
              </ThemedText>
            </Pressable>
            <Pressable
              style={[styles.formButton, { borderColor, borderWidth: 1 }]}
              onPress={handleFormCancel}
              disabled={formSaving}
            >
              <ThemedText style={styles.formButtonText}>{t.common.cancel}</ThemedText>
            </Pressable>
          </View>
        </View>
      ) : null}

      <FlatList
        data={waypoints}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 16 }]}
        ListEmptyComponent={
          <ThemedText style={styles.empty}>{t.waypoints.empty}</ThemedText>
        }
        renderItem={({ item }) => {
          const isEditing = editingId === item.id;
          const isDeleting = deletingId === item.id;
          return (
            <View style={[styles.card, { backgroundColor: cardColor, borderColor }]}>
              {isEditing ? (
                <ScrollView keyboardShouldPersistTaps="handled">
                  <View style={styles.editForm}>
                    <FormField
                      label={t.waypoints.name}
                      value={editName}
                      onChangeText={setEditName}
                      placeholder={t.waypoints.namePlaceholder}
                    />
                    <ThemedText type="defaultSemiBold">{t.waypoints.category}</ThemedText>
                    <OptionGroup
                      value={editCategory}
                      options={categoryOptions}
                      onChange={(v) => setEditCategory(v as WaypointCategory)}
                    />
                    <FormField
                      label={t.waypoints.note}
                      value={editNote}
                      onChangeText={setEditNote}
                      placeholder={t.waypoints.notePlaceholder}
                      multiline
                    />
                    <View style={styles.formActions}>
                      <Pressable
                        style={[styles.formButton, { backgroundColor: primaryColor }, (!editName.trim() || editSaving) && styles.disabled]}
                        onPress={handleEditSave}
                        disabled={!editName.trim() || editSaving}
                      >
                        <ThemedText style={[styles.formButtonText, { color: onPrimaryColor }]}>
                          {editSaving ? t.waypoints.saving : t.common.saveChanges}
                        </ThemedText>
                      </Pressable>
                      <Pressable
                        style={[styles.formButton, { borderColor, borderWidth: 1 }]}
                        onPress={() => setEditingId(null)}
                        disabled={editSaving}
                      >
                        <ThemedText style={styles.formButtonText}>{t.common.cancelEdit}</ThemedText>
                      </Pressable>
                    </View>
                  </View>
                </ScrollView>
              ) : (
                <>
                  <View style={styles.cardRow}>
                    <ThemedText type="defaultSemiBold" style={styles.flex}>
                      {item.name}
                    </ThemedText>
                    <ThemedText style={[styles.category, { color: primaryColor }]}>
                      {t.waypoints.categories[item.category as keyof typeof t.waypoints.categories] ?? item.category}
                    </ThemedText>
                  </View>
                  <ThemedText style={styles.coords}>
                    {item.lat.toFixed(5)}, {item.lng.toFixed(5)}
                  </ThemedText>
                  {item.note ? (
                    <ThemedText style={styles.note}>{item.note}</ThemedText>
                  ) : null}
                  <View style={styles.cardActions}>
                    <Pressable
                      style={[styles.actionButton, { borderColor: primaryColor }]}
                      onPress={() => startEdit(item)}
                    >
                      <ThemedText style={[styles.actionText, { color: primaryColor }]}>
                        {t.common.edit}
                      </ThemedText>
                    </Pressable>
                    <Pressable
                      style={[styles.actionButton, { borderColor: dangerColor }, isDeleting && styles.disabled]}
                      onPress={() => handleDelete(item)}
                      disabled={isDeleting}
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
  form: {
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 10,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  formActions: { flexDirection: 'row', gap: 8 },
  formButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  formButtonText: { fontWeight: '600', fontSize: 14 },
  editForm: { gap: 12 },
  list: { paddingHorizontal: 16, gap: 10 },
  empty: { opacity: 0.5, textAlign: 'center', marginTop: 40 },
  card: { borderRadius: 10, borderWidth: 1, padding: 14, gap: 6 },
  cardRow: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  category: { fontSize: 12, fontWeight: '600' },
  coords: { fontSize: 12, opacity: 0.6 },
  note: { fontSize: 13, opacity: 0.8 },
  cardActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  actionButton: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  actionText: { fontSize: 13, fontWeight: '500' },
});
