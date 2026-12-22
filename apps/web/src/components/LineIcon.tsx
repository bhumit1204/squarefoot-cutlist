import './LineIcon.css';

const PATHS = {
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2',
  plus: 'M12 5v14M5 12h14',
};

/** A small icon in the colour of the text around it. Only a decoration, so it isn't read out. */
export function LineIcon({ name }: { name: keyof typeof PATHS }) {
  return <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}
