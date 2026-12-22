import type { Order, SheetLayout, SheetMaterial, SheetRect } from '@squarefoot/core';
import { useId, useState } from 'react';
import { productColour } from '../../components/productColour';
import './SheetDrawing.css';

/** Text sizes are in mm on the sheet, as the drawing is scaled to fit the screen or paper. */
const LARGEST_TEXT = 46;
const READABLE_TEXT = 34;
/** Average width of a character, as a share of the text size. */
const CHARACTER = 0.58;
const LINE = 1.25;
/** Between the label and the edge of its piece. */
const INSET = 6;

interface Piece {
  rect: SheetRect;
  name: string;
  /** Not set for offcuts. */
  product?: string;
  colour?: string;
}

const sizeText = ({ length, width }: SheetRect) => `${length} × ${width}`;

/** The most detailed label that is still readable, or else the one that can be largest. */
function chooseLabel({ rect, name, product }: Piece, along: number, across: number) {
  const size = sizeText(rect);
  const options = [[name, size], [`${name}, ${size}`]];
  if (product) options.unshift([name, size, product]);
  const fitted = options.map((lines) => {
    const longest = Math.max(...lines.map((line) => line.length));
    return { lines, text: Math.min(LARGEST_TEXT, along / (longest * CHARACTER + 1), across / (lines.length * LINE)) };
  });
  return fitted.find((o) => o.text >= READABLE_TEXT) ?? fitted.reduce((a, b) => (b.text > a.text ? b : a));
}

function Label({ piece }: { piece: Piece }) {
  const { rect } = piece;
  // Tall, narrow pieces have their label turned.
  const turned = rect.width > rect.length;
  const along = Math.max(rect.length, rect.width) - 2 * INSET;
  const across = Math.min(rect.length, rect.width) - 2 * INSET;
  const { lines, text } = chooseLabel(piece, along, across);
  const middle = `translate(${rect.x + rect.length / 2} ${rect.y + rect.width / 2})`;

  return (
    <text className="sheet-drawing__label" fontSize={text} transform={middle + (turned ? ' rotate(-90)' : '')}>
      {lines.map((line, i) => (
        <tspan
          key={i} x={0} y={(i - (lines.length - 1) / 2) * text * LINE + text * 0.35}
          className={i === 0 ? 'sheet-drawing__name' : undefined}
        >
          {line}
        </tspan>
      ))}
    </text>
  );
}

interface Props {
  sheet: SheetLayout;
  material: SheetMaterial;
  order: Order;
}

/** One sheet to scale, with its length across the screen. */
export function SheetDrawing({ sheet, material, order }: Props) {
  const hatch = useId();
  const [hovered, setHovered] = useState<number | null>(null);
  const { sheetLength, sheetWidth } = material;

  const pieces: Piece[] = [
    ...sheet.offcuts.map((rect) => ({ rect, name: 'Offcut' })),
    ...sheet.placements.map((rect) => {
      const panel = order.panels.find((p) => p.id === rect.panelId)!;
      return {
        rect,
        name: panel.name,
        product: order.products.find((p) => p.id === panel.productId)?.name ?? 'Added by hand',
        colour: productColour(order, panel.productId),
      };
    }),
  ];
  const shown = hovered === null ? undefined : pieces[hovered];
  // Kept away from the sides, so that the box stays on the screen.
  const shownAt = shown && Math.min(85, Math.max(15, ((shown.rect.x + shown.rect.length / 2) / sheetLength) * 100));

  return (
    <div className="sheet-drawing">
      <svg
        className="sheet-drawing__sheet" viewBox={`0 0 ${sheetLength} ${sheetWidth}`} role="img"
        aria-label={`Sheet ${sheet.sheetNumber}: ${pieces.map((p) => `${p.name}${p.product ? `, ${p.product},` : ''} ${sizeText(p.rect)}`).join('; ')}`}
      >
        <pattern id={hatch} width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect className="sheet-drawing__hatch-back" width="28" height="28" />
          <line className="sheet-drawing__hatch-line" x1="0" y1="0" x2="0" y2="28" />
        </pattern>
        <rect className="sheet-drawing__waste" width={sheetLength} height={sheetWidth} />
        {pieces.map((piece, i) => (
          <g
            key={i}
            className={`sheet-drawing__piece ${piece.colour ? `sheet-drawing__piece--panel ${piece.colour}` : 'sheet-drawing__piece--offcut'}`}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
          >
            <rect
              x={piece.rect.x} y={piece.rect.y} width={piece.rect.length} height={piece.rect.width}
              fill={piece.colour ? undefined : `url(#${hatch})`}
            />
            <Label piece={piece} />
          </g>
        ))}
      </svg>
      {shown && (
        <div className="sheet-drawing__tooltip no-print" style={{ left: `${shownAt}%`, top: `${(shown.rect.y / sheetWidth) * 100}%` }}>
          <strong>{shown.name}</strong>
          {shown.product && <span>{shown.product}</span>}
          <span>{sizeText(shown.rect)} mm</span>
        </div>
      )}
    </div>
  );
}
