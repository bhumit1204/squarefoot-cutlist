import { LOGO } from '@squarefoot/core';
import './Logo.css';

const SIZES = {
  /** With the tagline, for documents and the login. */
  full: `0 0 ${LOGO.width} ${LOGO.fullHeight}`,
  name: `0 0 ${LOGO.width} ${LOGO.height}`,
  /** Only the square, for small places. */
  mark: `0 0 ${LOGO.markWidth} ${LOGO.height}`,
};

/** The logo in the colour of the text around it. Its place sets how large it is. */
export function Logo({ kind }: { kind: keyof typeof SIZES }) {
  return (
    <svg className={`logo logo--${kind}`} viewBox={SIZES[kind]} fillRule="evenodd" role="img" aria-label="SquareFoot Innovations">
      <path d={LOGO.mark} />
      {kind !== 'mark' && <path d={LOGO.name} />}
      {kind === 'full' && <path d={LOGO.tagline} />}
    </svg>
  );
}
