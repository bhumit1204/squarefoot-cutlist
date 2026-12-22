import './Icon.css';

/** Simple line drawings on a 24 × 24 grid. */
const PATHS = {
  panels: 'M4 4h7v16H4zM13 4h7v7h-7zM13 13h7v7h-7z',
  materials: 'M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5',
  edgeBand: 'M4 20V6a2 2 0 0 1 2-2h14M8 20V10a2 2 0 0 1 2-2h10',
  sheets: 'M3 6h18v12H3zM3 13h11M14 6v12',
  used: 'M4 12l5 5L20 6',
  wastage: 'M12 3a9 9 0 1 0 9 9h-9zM16 3.9A9 9 0 0 1 20.1 8H16z',
  cost: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  price: 'M3 12V4h8l10 10-8 8zM7.5 8.5h.01',
  total: 'M7 4h10M7 9h10M7 14h3a5 5 0 0 0 0-10M7 14l7 6',
};
export type IconName = keyof typeof PATHS;
export type Tone = 'blue' | 'green' | 'amber' | 'violet';

/** In a tinted square. Only a decoration, so it isn't read out. */
export function Icon({ name, tone }: { name: IconName; tone: Tone }) {
  return (
    <span className={`icon icon--${tone}`} aria-hidden="true">
      <svg viewBox="0 0 24 24"><path d={PATHS[name]} /></svg>
    </span>
  );
}
