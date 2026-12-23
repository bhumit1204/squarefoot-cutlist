import { formatDecimal, type EdgeBandType, type PanelEdges } from '@squarefoot/core';
import { useState } from 'react';
import './EdgeDiagram.css';

const PANEL = { left: 5, right: 47, top: 5, bottom: 25 };
const SIDES: { side: keyof PanelEdges; name: string; line: { x1: number; y1: number; x2: number; y2: number } }[] = [
  { side: 'l1', name: 'Top', line: { x1: PANEL.left, x2: PANEL.right, y1: PANEL.top, y2: PANEL.top } },
  { side: 'l2', name: 'Bottom', line: { x1: PANEL.left, x2: PANEL.right, y1: PANEL.bottom, y2: PANEL.bottom } },
  { side: 'w1', name: 'Left', line: { x1: PANEL.left, x2: PANEL.left, y1: PANEL.top, y2: PANEL.bottom } },
  { side: 'w2', name: 'Right', line: { x1: PANEL.right, x2: PANEL.right, y1: PANEL.top, y2: PANEL.bottom } },
];

/** A small panel with its banded edges highlighted. The length runs left to right. */
export function EdgeDiagram({ edges, edgeBands }: { edges: PanelEdges; edgeBands: EdgeBandType[] }) {
  const [tooltip, setTooltip] = useState<{ left: number; top: number } | null>(null);
  const banded = SIDES.filter(({ side }) => edges[side]).map((s) => ({
    ...s, band: edgeBands.find((b) => b.id === edges[s.side]),
  }));
  const lines = banded.map(({ name, band }) => `${name}: ${band ? [band.name, band.colour].filter(Boolean).join(', ') : 'no longer in Setup'}`);
  const thicknesses = [...new Set(banded.map(({ band }) => (band ? formatDecimal(band.thickness, 3) : '?')))];

  return (
    <span
      className="edge-diagram"
      onMouseEnter={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        setTooltip({ left: box.left + box.width / 2, top: box.top });
      }}
      onMouseLeave={() => setTooltip(null)}
    >
      <svg className="edge-diagram__panel" viewBox="0 0 52 30" role="img" aria-label={lines.join(', ') || 'No edge band'}>
        <rect
          className="edge-diagram__board" x={PANEL.left} y={PANEL.top}
          width={PANEL.right - PANEL.left} height={PANEL.bottom - PANEL.top}
        />
        {banded.map(({ side, line }) => <line key={side} className="edge-diagram__band" {...line} />)}
      </svg>
      {/* Also on paper, where there is no tooltip */}
      <span className="edge-diagram__thickness">{thicknesses.length > 0 ? `${thicknesses.join(' + ')} mm` : 'None'}</span>
      {tooltip && (
        <span className="edge-diagram__tooltip no-print" style={tooltip}>
          {(lines.length > 0 ? lines : ['No edge band']).map((line) => <span key={line}>{line}</span>)}
        </span>
      )}
    </span>
  );
}
