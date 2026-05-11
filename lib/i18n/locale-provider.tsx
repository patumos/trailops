import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

import { getSetting, setSetting } from '@/lib/db/settings';
import { useDatabase } from '@/lib/db/provider';
import { copy, Locale, locales } from '@/lib/i18n/strings';

const LOCALE_KEY = 'app_locale';

type LocaleContextValue = {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: typeof copy.en;
};

const LocaleContext = createContext<LocaleContextValue>({
  locale: 'en',
  setLocale: () => {},
  t: copy.en,
});

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const { db, ready } = useDatabase();
  const [locale, setLocaleState] = useState<Locale>('en');

  useEffect(() => {
    if (!db || !ready) return;
    let cancelled = false;
    getSetting(db, LOCALE_KEY)
      .then((value) => {
        if (cancelled) return;
        if (value && locales.includes(value as Locale)) {
          setLocaleState(value as Locale);
        }
      })
      .catch(() => {
        // Ignore locale load errors; default to English.
      });
    return () => {
      cancelled = true;
    };
  }, [db, ready]);

  const setLocale = (next: Locale) => {
    setLocaleState(next);
    if (!db) return;
    setSetting(db, LOCALE_KEY, next).catch(() => {
      // Ignore persistence errors.
    });
  };

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      t: copy[locale],
    }),
    [locale]
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  return useContext(LocaleContext);
}
