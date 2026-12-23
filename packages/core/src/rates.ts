import type { Settings } from './types';

/** For staff, who don't see what things cost. Everything needed for cutting stays. */
export function hideRates(settings: Settings, ratesId: string): Settings {
  return {
    ...settings,
    materials: settings.materials.map((m) => ({ ...m, pricePerSheet: 0 })),
    laminates: settings.laminates.map((l) => ({ ...l, pricePerSheet: 0 })),
    edgeBands: settings.edgeBands.map((b) => ({ ...b, pricePerMetre: 0 })),
    hardware: settings.hardware.map((h) => ({ ...h, price: 0 })),
    labour: { ...settings.labour, rate: 0 },
    margin: 0,
    ratesId,
  };
}

/** The rates as text, to tell whether two settings have the same. */
export const ratesText = ({ materials, laminates, edgeBands, hardware, labour, margin }: Settings): string =>
  JSON.stringify([
    materials.map((m) => [m.id, m.pricePerSheet]), laminates.map((l) => [l.id, l.pricePerSheet]),
    edgeBands.map((b) => [b.id, b.pricePerMetre]), hardware.map((h) => [h.id, h.price]), labour, margin,
  ]);
