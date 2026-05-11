import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { DatabaseProvider } from '@/lib/db/provider';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { LocaleProvider, useLocale } from '@/lib/i18n/locale-provider';
import { MapOverlayProvider } from '@/lib/map/overlay-context';
import { MapOverlay } from '@/components/map-overlay';
import { ColorSchemeProvider } from '@/lib/theme/color-scheme';
import { OfflineModeProvider } from '@/lib/app/offline-mode';

export const unstable_settings = {
  anchor: '(tabs)',
};

export default function RootLayout() {
  return (
    <DatabaseProvider>
      <LocaleProvider>
        <ColorSchemeProvider>
          <OfflineModeProvider>
            <ThemeWrapper />
          </OfflineModeProvider>
        </ColorSchemeProvider>
      </LocaleProvider>
    </DatabaseProvider>
  );
}

function ThemeWrapper() {
  const colorScheme = useColorScheme();

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <MapOverlayProvider>
        <AppNavigator />
        <MapOverlay />
        <StatusBar style="auto" />
      </MapOverlayProvider>
    </ThemeProvider>
  );
}

function AppNavigator() {
  const { t } = useLocale();

  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="modal" options={{ presentation: 'modal', title: t.modal.title }} />
    </Stack>
  );
}
