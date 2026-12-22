import { sampleSettings, type Settings } from '@squarefoot/core';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { loadSettings, saveSettings } from './storage';

interface SettingsStore {
  settings: Settings;
  /** False if the last change could not be saved in the browser. */
  saved: boolean;
  update: (changes: Partial<Settings>) => void;
  reset: () => void;
}

const SettingsContext = createContext<SettingsStore | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(loadSettings);
  const [saved, setSaved] = useState(true);

  useEffect(() => setSaved(saveSettings(settings)), [settings]);

  const store = useMemo<SettingsStore>(
    () => ({
      settings,
      saved,
      update: (changes) =>
        setSettings((s) => ({ ...s, ...changes, updatedAt: new Date().toISOString() })),
      reset: () => setSettings(sampleSettings),
    }),
    [settings, saved],
  );
  return <SettingsContext value={store}>{children}</SettingsContext>;
}

export function useSettings(): SettingsStore {
  const store = useContext(SettingsContext);
  if (!store) throw new Error('useSettings needs a SettingsProvider');
  return store;
}
