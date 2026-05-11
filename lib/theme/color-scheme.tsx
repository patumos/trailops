import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme as useSystemColorScheme } from 'react-native';

type Scheme = 'light' | 'dark' | null;

type ColorSchemeContextValue = {
  scheme: Scheme;
  setScheme: (value: Scheme) => void;
};

const ColorSchemeContext = createContext<ColorSchemeContextValue | null>(null);

export function ColorSchemeProvider({ children }: { children: ReactNode }) {
  const [scheme, setScheme] = useState<Scheme>(null);

  const value = useMemo(
    () => ({
      scheme,
      setScheme,
    }),
    [scheme]
  );

  return <ColorSchemeContext.Provider value={value}>{children}</ColorSchemeContext.Provider>;
}

export function useColorSchemeSetting() {
  const context = useContext(ColorSchemeContext);
  if (!context) {
    throw new Error('useColorSchemeSetting must be used within ColorSchemeProvider');
  }
  return context;
}

export function useAppColorScheme() {
  const systemScheme = useSystemColorScheme();
  const context = useContext(ColorSchemeContext);
  if (!context) {
    return systemScheme ?? 'light';
  }
  return context.scheme ?? systemScheme ?? 'light';
}
