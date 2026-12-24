import type { Order, SheetLayout, SheetRect, SheetType } from '@squarefoot/core';
import { useId, useState, type PointerEvent } from 'react';
import { useUnits, type Units } from '../../state/useUnits';
import { productColour } from '../../components/productColour';
import './SheetDrawing.css';
import type { SheetFocus } from './usedIn';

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
  /** The placement on this sheet. */
  placement?: number;
}

/** The most detailed label that is still readable, or else the one that can be largest. */
function chooseLabel({ name, product }: Piece, size: string, along: number, across: number) {
  const options = [[name, size], [`${name}, ${size}`]];
  if (product) options.unshift([name, size, product]);
  const fitted = options.map((lines) => {
    const longest = Math.max(...lines.map((line) => line.length));
    return { lines, text: Math.min(LARGEST_TEXT, along / (longest * CHARACTER + 1), across / (lines.length * LINE)) };
  });
  return fitted.find((o) => o.text >= READABLE_TEXT) ?? fitted.reduce((a, b) => (b.text > a.text ? b : a));
}

function Label({ piece, size }: { piece: Piece; size: string }) {
  const { rect } = piece;
  // Tall, narrow pieces have their label turned.
  const turned = rect.width > rect.length;
  const along = Math.max(rect.length, rect.width) - 2 * INSET;
  const across = Math.min(rect.length, rect.width) - 2 * INSET;
  const { lines, text } = chooseLabel(piece, size, along, across);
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
  material: SheetType;
  order: Order;
  focus: SheetFocus | null;
  /** The pointer is on a piece, or on the sheet between them. */
  onFocus: (focus: SheetFocus) => void;
}

/** Only for a mouse. After a tap, the piece stays shown until another one is tapped. */
const mouse = (enter: () => void, leave: () => void) => ({
  onPointerEnter: (event: PointerEvent) => event.pointerType === 'mouse' && enter(),
  onPointerLeave: (event: PointerEvent) => event.pointerType === 'mouse' && leave(),
});

/** One sheet to scale, with its length across the screen. */
export function SheetDrawing({ sheet, material, order, focus, onFocus }: Props) {
  const units: Units = useUnits();
  const sizeText = ({ length, width }: SheetRect) => units.sizes(length, width);
  const hatch = useId();
  const [hovered, setHovered] = useState<number | null>(null);
  const sheetLength = sheet.stockOffcut?.length ?? material.sheetLength;
  const sheetWidth = sheet.stockOffcut?.width ?? material.sheetWidth;

  const pieces: Piece[] = [
    ...sheet.offcuts.map((rect) => ({ rect, name: 'Offcut' })),
    ...sheet.placements.map((rect, placement) => {
      const panel = order.panels.find((p) => p.id === rect.panelId)!;
      return {
        rect,
        placement,
        name: rect.face ? `${panel.name}, ${rect.face} side` : panel.name,
        product: order.products.find((p) => p.id === (panel.productId ?? panel.belongsTo?.productId))?.name ?? 'Added by hand',
        colour: productColour(order, panel.productId ?? panel.belongsTo?.productId ?? null),
      };
    }),
  ];
  const shown = hovered === null ? undefined : pieces[hovered];
  // Kept away from the sides, so that the box stays on the screen.
  const shownAt = shown && Math.min(85, Math.max(15, ((shown.rect.x + shown.rect.length / 2) / sheetLength) * 100));

  const show = (index: number | null) => {
    setHovered(index);
    const placement = index === null ? undefined : pieces[index]!.placement;
    onFocus({ materialId: sheet.materialId, sheetNumber: sheet.sheetNumber, placement: placement ?? null });
  };
  const isFocused = (piece: Piece) =>
    focus?.materialId === sheet.materialId && focus.sheetNumber === sheet.sheetNumber &&
    piece.placement !== undefined && focus.placement === piece.placement;

  return (
    <div className="sheet-drawing" {...mouse(() => show(null), () => setHovered(null))}>
      <svg
        className="sheet-drawing__sheet" viewBox={`0 0 ${sheetLength} ${sheetWidth}`} role="group"
        aria-label={sheet.stockOffcut ? 'Offcut from stock' : `Sheet ${sheet.sheetNumber}`}
      >
        <pattern id={hatch} width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect className="sheet-drawing__hatch-back" width="28" height="28" />
          <line className="sheet-drawing__hatch-line" x1="0" y1="0" x2="0" y2="28" />
        </pattern>
        <rect className="sheet-drawing__waste" width={sheetLength} height={sheetWidth} />
        {pieces.map((piece, i) => (
          <g
            key={i}
            role="img" aria-label={[piece.name, piece.product, sizeText(piece.rect)].filter(Boolean).join(', ')}
            tabIndex={piece.placement === undefined ? undefined : 0}
            className={`sheet-drawing__piece${isFocused(piece) ? ' sheet-drawing__piece--focused' : ''} ${piece.colour ? `sheet-drawing__piece--panel ${piece.colour}` : 'sheet-drawing__piece--offcut'}`}
            {...mouse(() => show(i), () => show(null))}
            onClick={() => show(i)}
            onFocus={() => show(i)}
            onBlur={() => setHovered(null)}
          >
            <rect
              x={piece.rect.x} y={piece.rect.y} width={piece.rect.length} height={piece.rect.width}
              fill={piece.colour ? undefined : `url(#${hatch})`}
            />
            <Label piece={piece} size={sizeText(piece.rect)} />
          </g>
        ))}
      </svg>
      {shown && (
        <div className="sheet-drawing__tooltip no-print" style={{ left: `${shownAt}%`, top: `${(shown.rect.y / sheetWidth) * 100}%` }}>
          <strong>{shown.name}</strong>
          {shown.product && <span>{shown.product}</span>}
          <span>{units.sizesWithUnit(shown.rect.length, shown.rect.width)}</span>
        </div>
      )}
    </div>
  );
}
