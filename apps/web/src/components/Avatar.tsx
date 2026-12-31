import './Avatar.css';

/** The first letters of a name. Only a decoration, as the name stands next to it. */
export function Avatar({ name }: { name: string }) {
  const words = name.replace(/\(.*\)/, '').trim().split(/\s+/).filter(Boolean);
  // By letter and not by code unit, so that Hindi names work too
  const letters = [words[0], words.length > 1 && words.at(-1)].map((word) => (word ? [...word][0] : '')).join('');
  return <span className="avatar" aria-hidden="true">{letters.toUpperCase() || '?'}</span>;
}
