import './LineIcon.css';

const PATHS = {
  home: 'M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z',
  cabinet: 'M5 3h14v18H5zM12 3v18M9.5 11v2.5M14.5 11v2.5',
  rupee: 'M7 4h10M7 9h10M7 14h3a5 5 0 0 0 0-10M7 14l7 6',
  bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  building: 'M4 21V5l8-2v18M12 9h8v12M3 21h18M7 8h2M7 12h2M7 16h2M15 13h2M15 17h2',
  box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  chart: 'M4 20h16M7 16v-5M12 16V6M17 16v-8',
  people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.9c2.1.7 3.5 2.4 3.5 5.1',
  flag: 'M5 21V4M5 4h12l-2.5 4L17 12H5',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.5-6 8-6s8 2 8 6',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2',
  board: 'M4 4h16v16H4zM9.5 4v16M14.5 4v16',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20',
  plus: 'M12 5v14M5 12h14',
};

export type LineIconName = keyof typeof PATHS;

/** A small icon in the colour of the text around it. Only a decoration, so it isn't read out. */
export function LineIcon({ name }: { name: LineIconName }) {
  return <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}
