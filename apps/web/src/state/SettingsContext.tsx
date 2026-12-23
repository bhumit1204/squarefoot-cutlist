import { sampleSettings, type Settings } from '@squarefoot/core';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from './api';
import { saveQueue } from './saveQueue';

interface SettingsStore {
  settings: Settings;
  update: (changes: Partial<Settings>) => void;
  /** Everything but the company details. */
  reset: () => void;
  /** Takes over what was changed on another computer. */
  receive: (settings: Settings, version: number) => void;
}

const SettingsContext = createContext<SettingsStore | null>(null);

export function SettingsProvider({ start, children }: { start: { settings: Settings; settingsVersion: number }; children: ReactNode }) {
  const [settings, setSettings] = useState(start.settings);
  const version = useRef(start.settingsVersion);
  /** What the server has, or is about to get. */
  const known = useRef(settings);

  useEffect(() => {
    if (settings === known.current) return;
    known.current = settings;
    saveQueue.add('settings', async () => {
      const saved = await api<{ version: number }>('PUT', '/settings', { settings, version: version.current });
      version.current = saved.version;
    });
  }, [settings]);

  const store = useMemo<SettingsStore>(
    () => ({
      settings,
      update: (changes) => setSettings((s) => ({ ...s, ...changes, updatedAt: new Date().toISOString() })),
      reset: () => setSettings((s) => ({ ...sampleSettings, company: s.company })),
      receive: (next, nextVersion) => {
        if (nextVersion === version.current) return;
        version.current = nextVersion;
        known.current = next;
        setSettings(next);
      },
    }),
    [settings],
  );
  return <SettingsContext value={store}>{children}</SettingsContext>;
}

export function useSettings(): SettingsStore {
  const store = useContext(SettingsContext);
  if (!store) throw new Error('useSettings needs a SettingsProvider');
  return store;
}
