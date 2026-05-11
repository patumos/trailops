import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

type OfflineModeContextValue = {
  enabled: boolean;
  setEnabled: (value: boolean) => void;
};

const OfflineModeContext = createContext<OfflineModeContextValue | null>(null);

export function OfflineModeProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(false);
  const value = useMemo(() => ({ enabled, setEnabled }), [enabled]);
  return <OfflineModeContext.Provider value={value}>{children}</OfflineModeContext.Provider>;
}

export function useOfflineMode() {
  const context = useContext(OfflineModeContext);
  if (!context) {
    throw new Error('useOfflineMode must be used within OfflineModeProvider');
  }
  return context;
}
