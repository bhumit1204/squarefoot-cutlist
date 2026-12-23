import { code128, type Barcode as Bars } from '@squarefoot/core';
import './Barcode.css';

/** White space a scanner needs on both sides, in bar widths. */
const QUIET = 10;

function barsOf(text: string): Bars | null {
  try {
    return code128(text);
  } catch {
    // It has letters that a barcode can't have. The text below it can still be read.
    return null;
  }
}

/** A Code 128 barcode as wide as its place, with its text below it. */
export function Barcode({ text }: { text: string }) {
  const barcode = barsOf(text);
  return (
    <div className="barcode">
      {barcode && (
        <svg
          className="barcode__bars" viewBox={`${-QUIET} 0 ${barcode.width + 2 * QUIET} 1`} preserveAspectRatio="none"
          shapeRendering="crispEdges" role="img" aria-label={`Barcode ${text}`}
        >
          {barcode.bars.map(({ x, width }) => <rect key={x} x={x} y={0} width={width} height={1} />)}
        </svg>
      )}
      <span className="barcode__text">{text}</span>
    </div>
  );
}
