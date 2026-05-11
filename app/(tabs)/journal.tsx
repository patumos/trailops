import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useDatabase } from '@/lib/db/provider';
import {
  createJournalEntry,
  deleteJournalEntry,
  getActiveTrip,
  listJournalEntries,
} from '@/lib/db/repository';
import type { JournalRecord } from '@/lib/db/types';
import { useLocale } from '@/lib/i18n/locale-provider';

function formatDate(ms: number): string {
  return new Date(ms).toLocaleString();
}

export default function JournalScreen() {
  const { t } = useLocale();
  const insets = useSafeAreaInsets();
  const { db, ready } = useDatabase();
  const primaryColor = useThemeColor({}, 'primary');
  const onPrimaryColor = useThemeColor({}, 'onPrimary');
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');
  const dangerColor = useThemeColor({}, 'danger');
  const textColor = useThemeColor({}, 'text');

  const [entries, setEntries] = useState<JournalRecord[]>([]);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!db) return;
    setEntries(await listJournalEntries(db));
  }, [db]);

  useEffect(() => {
    if (ready) load();
  }, [ready, load]);

  const handleSave = useCallback(async () => {
    if (!db || !draft.trim()) return;
    const trip = await getActiveTrip(db);
    if (!trip) {
      Alert.alert(t.trips.title, t.trips.empty);
      return;
    }
    setSaving(true);
    await createJournalEntry(db, { trip_id: trip.id, body: draft.trim() });
    setDraft('');
    await load();
    setSaving(false);
  }, [db, draft, load, t]);

  const handleDelete = useCallback(
    (entry: JournalRecord) => {
      Alert.alert(t.journal.deleteTitle, t.journal.deleteBody, [
        { text: t.common.cancel, style: 'cancel' },
        {
          text: t.common.delete,
          style: 'destructive',
          onPress: async () => {
            if (!db) return;
            await deleteJournalEntry(db, entry.id);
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
        <ThemedText type="title">{t.journal.title}</ThemedText>
        <ThemedText style={styles.subtitle}>{t.journal.subtitle}</ThemedText>
      </View>

      <View style={[styles.compose, { backgroundColor: cardColor, borderColor }]}>
        <TextInput
          style={[styles.input, { color: textColor }]}
          placeholder={t.journal.bodyPlaceholder}
          placeholderTextColor={textColor + '66'}
          value={draft}
          onChangeText={setDraft}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
        />
        <Pressable
          style={[styles.saveButton, { backgroundColor: primaryColor, opacity: draft.trim() ? 1 : 0.4 }]}
          onPress={handleSave}
          disabled={saving || !draft.trim()}>
          <ThemedText style={[styles.saveButtonText, { color: onPrimaryColor }]}>
            {saving ? t.journal.saving : t.journal.addEntry}
          </ThemedText>
        </Pressable>
      </View>

      <FlatList
        data={entries}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 16 }]}
        ListEmptyComponent={
          <ThemedText style={styles.empty}>{t.journal.empty}</ThemedText>
        }
        renderItem={({ item }) => (
          <View style={[styles.card, { backgroundColor: cardColor, borderColor }]}>
            <ThemedText style={styles.date}>{formatDate(item.updated_at)}</ThemedText>
            <ThemedText style={styles.body}>{item.body}</ThemedText>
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
  compose: {
    margin: 16,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  input: { fontSize: 15, minHeight: 80 },
  saveButton: {
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  saveButtonText: { fontWeight: '600', fontSize: 15 },
  list: { paddingHorizontal: 16, gap: 10 },
  empty: { opacity: 0.5, textAlign: 'center', marginTop: 20 },
  card: { borderRadius: 10, borderWidth: 1, padding: 14, gap: 6 },
  date: { fontSize: 11, opacity: 0.5 },
  body: { fontSize: 15, lineHeight: 22 },
  deleteButton: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  deleteText: { fontSize: 12, fontWeight: '500' },
});
