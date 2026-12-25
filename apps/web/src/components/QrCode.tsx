import qrcode from 'qrcode-generator';
import { useMemo } from 'react';
import './QrCode.css';

/** White space a phone needs around it, in squares. */
const QUIET = 4;

/** A QR code as a drawing. @param label what it is for, read out to those who can't see it */
export function QrCode({ text, label }: { text: string; label: string }) {
  const { size, path } = useMemo(() => {
    const code = qrcode(0, 'M');
    code.addData(text);
    code.make();
    const count = code.getModuleCount();
    let squares = '';
    for (let y = 0; y < count; y++) {
      for (let x = 0; x < count; x++) if (code.isDark(y, x)) squares += `M${x} ${y}h1v1h-1z`;
    }
    return { size: count, path: squares };
  }, [text]);
  return (
    <svg className="qr-code" viewBox={`${-QUIET} ${-QUIET} ${size + 2 * QUIET} ${size + 2 * QUIET}`} shapeRendering="crispEdges" role="img" aria-label={label}>
      <path d={path} />
    </svg>
  );
}
