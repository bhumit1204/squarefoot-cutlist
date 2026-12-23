import { productModel, sheetType, type ModelPiece, type Product, type Settings } from '@squarefoot/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useUnits } from '../../state/useUnits';
import { boardColour } from './boardColour';
import { pieceId } from './pieceIds';
import { ProductScene, type SceneContent } from './scene';
import './View3D.css';

export interface View3DProps {
  /** One unit of each is shown, next to each other. */
  products: Product[];
  settings: Settings;
  /** From `pieceId`. The other parts become see-through. */
  highlighted?: ReadonlySet<string> | undefined;
  open?: boolean;
  /** For screen readers. */
  label: string;
}

const TURN_PER_PIXEL = 0.008;
const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15],
};

function buildContent(products: Product[], settings: Settings) {
  const names = new Map<string, { piece: ModelPiece; product: Product }>();
  const items = products.flatMap((product) => {
    try {
      const { pieces, rods } = productModel(product, settings);
      const counts = new Map<string, number>();
      const blocks = pieces.map((piece) => {
        const index = counts.get(piece.partKey) ?? 0;
        counts.set(piece.partKey, index + 1);
        const id = pieceId(product.id, piece.partKey, index);
        names.set(id, { piece, product });
        const surface = sheetType(piece.faces.outer ?? piece.faces.inner ?? piece.materialId, settings);
        return { id, place: piece.place, colour: boardColour(surface?.colour, surface?.name) };
      });
      const { id, width, height, depth } = product;
      return [{ id, width, height, depth, blocks, rods }];
    } catch {
      // It can't be made as entered. Its card says why.
      return [];
    }
  });
  return { items, names };
}

/** Loaded only when needed, as the 3D library is large. Use `Lazy3D`. */
export default function View3D({ products, settings, highlighted, open = false, label }: View3DProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ProductScene | null>(null);
  const [failed, setFailed] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const units = useUnits();

  const { items, names } = useMemo(() => buildContent(products, settings), [products, settings]);
  const marked = useMemo<SceneContent['highlighted']>(() => highlighted ?? null, [highlighted]);

  useEffect(() => {
    const element = canvas.current!;
    try {
      scene.current = new ProductScene(element);
    } catch {
      setFailed(true);
      return;
    }
    const observer = new ResizeObserver(() => scene.current?.setSize(element.clientWidth, element.clientHeight));
    observer.observe(element);
    return () => {
      observer.disconnect();
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);
  useEffect(() => scene.current?.setContent({ items, highlighted: marked }), [items, marked]);
  useEffect(() => {
    scene.current?.setOpen(open, !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, [open]);

  if (failed) return <p className="view-3d__failed">This browser can’t show 3D. The front view still works.</p>;

  const shown = hovered ? names.get(hovered) : undefined;
  return (
    <div className="view-3d">
      <canvas
        ref={canvas} className="view-3d__canvas" tabIndex={0} role="img"
        aria-label={`${label}. Drag, or use the arrow keys, to turn it.`}
        onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            scene.current?.turn(event.movementX * TURN_PER_PIXEL, event.movementY * TURN_PER_PIXEL);
            return;
          }
          const box = event.currentTarget.getBoundingClientRect();
          setHovered(scene.current?.blockAt((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height) ?? null);
        }}
        onPointerLeave={() => setHovered(null)}
        onKeyDown={(event) => {
          const by = KEYS[event.key];
          if (!by) return;
          event.preventDefault();
          scene.current?.turn(...by);
        }}
      />
      {shown && (
        <p className="view-3d__part">
          <strong>{shown.piece.name}</strong>
          {products.length > 1 && `, ${shown.product.name}`}, {units.sizesWithUnit(...faceSize(shown.piece))}
        </p>
      )}
      <div className="view-3d__zoom">
        <button type="button" className="view-3d__button" aria-label="Zoom in" onClick={() => scene.current?.zoom(0.8)}>+</button>
        <button type="button" className="view-3d__button" aria-label="Zoom out" onClick={() => scene.current?.zoom(1.25)}>−</button>
      </div>
    </div>
  );
}

/** Its two larger sides, in whole mm. */
function faceSize({ place }: ModelPiece): [number, number] {
  const [, b, a] = [place.width, place.height, place.depth].sort((x, y) => x - y);
  return [Math.round(a!), Math.round(b!)];
}
