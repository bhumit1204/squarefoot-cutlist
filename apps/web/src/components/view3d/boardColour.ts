/** Everyday colour names, for a likely look in the 3D view. The first one found in the text counts. */
const COLOURS: [RegExp, string][] = [
  [/walnut|wenge/i, '#7a5236'],
  [/teak|sheesham/i, '#a8713f'],
  [/oak|ash|maple|beech|birch/i, '#cfa877'],
  [/mahogany|cherry|rosewood/i, '#83402f'],
  [/black|charcoal/i, '#3a3d42'],
  [/gr[ea]y|slate|cement|concrete/i, '#9a9da1'],
  [/cream|ivory|beige|almond/i, '#efe3c8'],
  [/blue|navy/i, '#4f76a8'],
  [/green|olive|sage/i, '#7f9a76'],
  [/red|maroon|wine/i, '#a23b3b'],
  [/yellow|mustard/i, '#dcb04a'],
  [/orange/i, '#d9803b'],
  [/pink|rose/i, '#dfa5ad'],
  [/brown|coffee/i, '#80604a'],
  [/white|frosty/i, '#f6f4ef'],
];
const PLAIN_BOARD = '#e3cfab';

/** @param names the most telling one first, such as the colour before the name */
export function boardColour(...names: (string | undefined)[]): string {
  for (const name of names) {
    const found = name && COLOURS.find(([word]) => word.test(name));
    if (found) return found[1];
  }
  return PLAIN_BOARD;
}
