import { sampleSettings, type Settings } from '@squarefoot/core';

/** Raise the number if saved data can no longer be read by the app. */
const SETTINGS_KEY = 'squarefoot.settings.v1';

/** Saved settings, or the samples if nothing usable is saved. */
export function loadSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null') as Settings | null;
    if (!saved || !Array.isArray(saved.materials)) return sampleSettings;
    // The samples fill in any setting that was added to the app after the data was saved.
    return {
      ...sampleSettings,
      ...saved,
      rules: { ...sampleSettings.rules, ...saved.rules },
      company: { ...sampleSettings.company, ...saved.company },
    };
  } catch {
    return sampleSettings;
  }
}

/** Returns false if the browser won't save, for example because storage is full or blocked. */
export function saveSettings(settings: Settings): boolean {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}
