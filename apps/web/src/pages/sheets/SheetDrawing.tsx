import type { Panel, SheetLayout, SheetMaterial, SheetRect } from '@squarefoot/core';
import './SheetDrawing.css';

/** Text sizes are in mm on the sheet, as the drawing is scaled to fit the screen or paper. */
const LARGEST_TEXT = 44;
const DIMENSION_TEXT = 34;
/** Average width of a character, as a share of the text size. */
const CHARACTER = 0.58;
/** Pieces at least this big have their dimensions along the edges, the others in the label. */
const ROOM_FOR_DIMENSIONS = { length: 300, width: 220 };

const hasRoom = (r: SheetRect) =>
  r.length >= ROOM_FOR_DIMENSIONS.length && r.width >= ROOM_FOR_DIMENSIONS.width;

/** Lines of text in the middle of a rectangle, as large as fits. Turned on tall, narrow ones. */
function Label({ rect, lines, inset = 0 }: { rect: SheetRect; lines: string[]; inset?: number }) {
  const turned = rect.width > rect.length;
  const along = Math.max(rect.length, rect.width) - 2 * inset;
  const across = Math.min(rect.length, rect.width) - 2 * inset;
  const sizeFor = (text: string[]) => {
    const longest = Math.max(...text.map((line) => line.length));
    return Math.min(LARGEST_TEXT, along / (longest * CHARACTER + 1), across / (text.length * 1.25));
  };
  // Long, thin pieces have more room for one line.
  const single = [lines.join(', ')];
  const shown = sizeFor(single) > sizeFor(lines) ? single : lines;
  const size = sizeFor(shown);
  const middle = `translate(${rect.x + rect.length / 2} ${rect.y + rect.width / 2})`;

  return (
    <text className="sheet-drawing__label" fontSize={size} transform={middle + (turned ? ' rotate(-90)' : '')}>
      {shown.map((line, i) => (
        <tspan key={i} x={0} y={(i - (shown.length - 1) / 2) * size * 1.25 + size * 0.35}>{line}</tspan>
      ))}
    </text>
  );
}

/** The length inside the top edge and the width inside the left edge. */
function Dimensions({ rect }: { rect: SheetRect }) {
  const gap = DIMENSION_TEXT * 1.1;
  return (
    <g className="sheet-drawing__dimension" fontSize={DIMENSION_TEXT}>
      <text x={rect.x + rect.length / 2} y={rect.y + gap}>{rect.length}</text>
      <text transform={`translate(${rect.x + gap} ${rect.y + rect.width / 2}) rotate(-90)`}>{rect.width}</text>
    </g>
  );
}

function Piece({ rect, name, kind }: { rect: SheetRect; name: string[]; kind: 'panel' | 'offcut' }) {
  const roomy = hasRoom(rect);
  const size = `${rect.length} × ${rect.width}`;
  return (
    <g className={`sheet-drawing__piece sheet-drawing__piece--${kind}`}>
      <title>{`${name.join(', ')}, ${size} mm`}</title>
      <rect x={rect.x} y={rect.y} width={rect.length} height={rect.width} />
      {roomy && <Dimensions rect={rect} />}
      <Label rect={rect} lines={roomy ? name : [name.join(', '), size]} inset={roomy ? DIMENSION_TEXT * 1.4 : 6} />
    </g>
  );
}

interface Props {
  sheet: SheetLayout;
  material: SheetMaterial;
  panels: Panel[];
  productName: (productId: string | null) => string | undefined;
}

/** One sheet to scale, with its length across the screen. */
export function SheetDrawing({ sheet, material, panels, productName }: Props) {
  const pieces = sheet.placements.map((placement) => {
    const panel = panels.find((p) => p.id === placement.panelId)!;
    const product = productName(panel.productId);
    return { placement, name: product ? [panel.name, product] : [panel.name] };
  });

  return (
    <svg
      className="sheet-drawing" viewBox={`0 0 ${material.sheetLength} ${material.sheetWidth}`} role="img"
      aria-label={`Sheet ${sheet.sheetNumber}: ${pieces.map(({ placement, name }) => `${name.join(', ')} ${placement.length} × ${placement.width}`).join('; ')}`}
    >
      <rect className="sheet-drawing__waste" width={material.sheetLength} height={material.sheetWidth} />
      {sheet.offcuts.map((rect, i) => <Piece key={i} rect={rect} name={['Offcut']} kind="offcut" />)}
      {pieces.map(({ placement, name }, i) => <Piece key={i} rect={placement} name={name} kind="panel" />)}
    </svg>
  );
}
