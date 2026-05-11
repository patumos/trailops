import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { SQLiteDatabase } from 'expo-sqlite';

import { getDatabase } from '@/lib/db/database';

type DatabaseContextValue = {
  db: SQLiteDatabase | null;
  ready: boolean;
  error: Error | null;
};

const DatabaseContext = createContext<DatabaseContextValue>({
  db: null,
  ready: false,
  error: null,
});

export function DatabaseProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<SQLiteDatabase | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let mounted = true;
    getDatabase()
      .then((database) => {
        if (!mounted) return;
        setDb(database);
        setReady(true);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err as Error);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const value = useMemo(() => ({ db, ready, error }), [db, ready, error]);

  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>;
}

export function useDatabase() {
  return useContext(DatabaseContext);
}
