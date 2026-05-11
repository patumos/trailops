import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useDatabase } from '@/lib/db/provider';
import { useLocale } from '@/lib/i18n/locale-provider';
import { locales } from '@/lib/i18n/strings';
import { useThemeColor } from '@/hooks/use-theme-color';
import { exportToPackage, importFromPackage } from '@/lib/db/export-import';
import { useColorSchemeSetting } from '@/lib/theme/color-scheme';
import { useOfflineMode } from '@/lib/app/offline-mode';
import { seedDemoData } from '@/lib/db/seed-demo';
import { clearDemoData } from '@/lib/db/clear-demo';

export default function SettingsScreen() {
  const { db, ready, error } = useDatabase();
  const insets = useSafeAreaInsets();
  const [includeMedia, setIncludeMedia] = useState(true);
  const [photosOnly, setPhotosOnly] = useState(false);
  const [last30Days, setLast30Days] = useState(false);
  const [busy, setBusy] = useState(false);
  const { locale, setLocale, t } = useLocale();
  const { scheme, setScheme } = useColorSchemeSetting();
  const { enabled: offlineMode, setEnabled: setOfflineMode } = useOfflineMode();
  const buttonColor = useThemeColor({}, 'button');
  const primaryColor = useThemeColor({}, 'primary');
  const primaryText = useThemeColor({}, 'onPrimary');
  const borderColor = useThemeColor({}, 'border');
  const isDarkMode = scheme === 'dark';

  if (error) {
    return (
      <ThemedView style={styles.centered}>
        <ThemedText type="subtitle">{t.common.databaseError}</ThemedText>
        <ThemedText>{error.message}</ThemedText>
      </ThemedView>
    );
  }

  if (!ready) {
    return (
      <ThemedView style={styles.centered}>
        <ActivityIndicator />
        <ThemedText>{t.common.preparingOffline}</ThemedText>
      </ThemedView>
    );
  }

  return (
    <ScrollView contentContainerStyle={[styles.container, { paddingTop: insets.top + 12 }]}>
      <ThemedText type="title">{t.tabs.settings}</ThemedText>
      <ThemedText>{t.settings.subtitle}</ThemedText>

      <ThemedText type="defaultSemiBold">{t.settings.language}</ThemedText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.langRow}>
        {locales.map((lang) => (
          <Pressable
            key={lang}
            onPress={() => setLocale(lang)}
            style={[
              styles.langButton,
              { borderColor },
              locale === lang && { backgroundColor: buttonColor },
            ]}
          >
            <ThemedText type="defaultSemiBold">{lang.toUpperCase()}</ThemedText>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.toggleRow}>
        <View style={styles.toggleLabel}>
          <ThemedText type="defaultSemiBold">{t.settings.darkMode}</ThemedText>
          <ThemedText>{t.settings.darkModeBody}</ThemedText>
        </View>
        <Switch
          value={isDarkMode}
          onValueChange={(value) => setScheme(value ? 'dark' : 'light')}
        />
      </View>

      <View style={styles.toggleRow}>
        <View style={styles.toggleLabel}>
          <ThemedText type="defaultSemiBold">{t.settings.offlineMode}</ThemedText>
          <ThemedText>{t.settings.offlineModeBody}</ThemedText>
        </View>
        <Switch value={offlineMode} onValueChange={setOfflineMode} />
      </View>

      <ThemedText type="defaultSemiBold">{t.settings.dataTitle}</ThemedText>
      <View style={styles.toggleRow}>
        <View style={styles.toggleLabel}>
          <ThemedText type="defaultSemiBold">{t.settings.exportIncludeMedia}</ThemedText>
          <ThemedText>{t.settings.exportIncludeMediaBody}</ThemedText>
        </View>
        <Switch value={includeMedia} onValueChange={setIncludeMedia} />
      </View>
      <View style={[styles.toggleRow, !includeMedia && styles.toggleDisabled]}>
        <View style={styles.toggleLabel}>
          <ThemedText type="defaultSemiBold">{t.settings.exportPhotosOnly}</ThemedText>
          <ThemedText>{t.settings.exportPhotosOnlyBody}</ThemedText>
        </View>
        <Switch value={photosOnly} onValueChange={setPhotosOnly} disabled={!includeMedia} />
      </View>
      <View style={styles.toggleRow}>
        <View style={styles.toggleLabel}>
          <ThemedText type="defaultSemiBold">{t.settings.exportRecent}</ThemedText>
          <ThemedText>{t.settings.exportRecentBody}</ThemedText>
        </View>
        <Switch value={last30Days} onValueChange={setLast30Days} />
      </View>

      <Pressable
        style={[styles.button, { backgroundColor: primaryColor }]}
        onPress={async () => {
          if (!db) return;
          try {
            await exportToPackage(db, { includeMedia, photosOnly, lastDays: last30Days ? 30 : null });
            Alert.alert(t.settings.exportSuccessTitle, t.settings.exportSuccessBody);
          } catch {
            Alert.alert(t.settings.importFailedTitle, t.settings.importFailedBody);
          }
        }}
      >
        <ThemedText type="defaultSemiBold" style={{ color: primaryText }}>
          {t.settings.exportData}
        </ThemedText>
      </Pressable>

      <Pressable
        style={[styles.button, { backgroundColor: primaryColor }]}
        onPress={async () => {
          if (!db) return;
          try {
            await importFromPackage(db);
            Alert.alert(t.settings.importSuccessTitle, t.settings.importSuccessBody);
          } catch {
            Alert.alert(t.settings.importFailedTitle, t.settings.importFailedBody);
          }
        }}
      >
        <ThemedText type="defaultSemiBold" style={{ color: primaryText }}>
          {t.settings.importData}
        </ThemedText>
      </Pressable>

      <ThemedText type="defaultSemiBold">{t.settings.demoTitle}</ThemedText>

      <Pressable
        style={[styles.button, { backgroundColor: primaryColor }, busy && styles.buttonDisabled]}
        disabled={busy}
        onPress={async () => {
          if (!db) return;
          setBusy(true);
          try {
            const seeded = await seedDemoData(db);
            if (seeded) {
              Alert.alert(t.settings.loadDemoSuccess, t.settings.loadDemoSuccessBody);
            } else {
              Alert.alert(t.settings.loadDemoSuccess, t.settings.loadDemoAlreadyBody);
            }
          } finally {
            setBusy(false);
          }
        }}
      >
        <ThemedText type="defaultSemiBold" style={{ color: primaryText }}>
          {busy ? t.common.loading : t.settings.loadDemo}
        </ThemedText>
      </Pressable>

      <Pressable
        style={[styles.button, styles.buttonDestructive, busy && styles.buttonDisabled]}
        disabled={busy}
        onPress={() => {
          Alert.alert(t.settings.clearDemoTitle, t.settings.clearDemoBody, [
            { text: t.common.cancel, style: 'cancel' },
            {
              text: t.settings.clearDemo,
              style: 'destructive',
              onPress: async () => {
                if (!db) return;
                setBusy(true);
                try {
                  await clearDemoData(db);
                  Alert.alert(t.settings.clearDemoSuccess, t.settings.clearDemoSuccessBody);
                } finally {
                  setBusy(false);
                }
              },
            },
          ]);
        }}
      >
        <ThemedText type="defaultSemiBold" style={styles.buttonDestructiveText}>
          {t.settings.clearDemo}
        </ThemedText>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  container: { padding: 20, gap: 16 },
  langRow: { gap: 10 },
  langButton: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  button: {
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  buttonDisabled: { opacity: 0.5 },
  buttonDestructive: {
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#c0392b',
  },
  buttonDestructiveText: { color: '#fff' },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  toggleLabel: { flex: 1, gap: 4 },
  toggleDisabled: { opacity: 0.5 },
});
