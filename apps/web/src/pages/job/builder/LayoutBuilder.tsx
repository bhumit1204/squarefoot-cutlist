import {
  addDivider, addFront, clearSection, frontTarget, moveDivider, pathTo, productProblem, removeDivider, setDrawers, setRod,
  type CustomProduct, type Settings,
} from '@squarefoot/core';
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Button } from '../../../components/Button';
import { Notice } from '../../../components/Notice';
import { newRecord } from '../../../state/records';
import { useUnits } from '../../../state/useUnits';
import { SketchShapes } from '../ProductSketch';
import { BuilderPanel, type Selection } from './BuilderPanel';
import './LayoutBuilder.css';
import { around, contains, nearest, planOf, snap, type Divider, type Plan, type Rect } from './plan';
import { ToolIcon, TOOLS, type Tool } from './tools';

/** The largest the drawing gets, in pixels. */
const MOST = { width: 460, height: 480 };
/** A press that moves less than this is a tap. */
const TAP = 6;
const KEY_STEP = 10;
const UNDO_STEPS = 50;

interface Drop {
  sectionId: string;
  /** Along the direction in which the board is placed, in the drawing. */
  at: number;
  /** What the part would cover. */
  shown: Rect;
  /** For shelves and partitions: the space on both sides. */
  spaces?: [number, number];
}

interface Props {
  product: CustomProduct;
  settings: Settings;
  colour: string;
  onChange: (product: CustomProduct) => void;
}

/**
 * The inside of a custom product, put together by dragging parts into the front view. Each part
 * can also be tapped and then placed with a second tap, or with the keyboard.
 */
export function LayoutBuilder({ product, settings, colour, onChange }: Props) {
  const units = useUnits();
  const svg = useRef<SVGSVGElement>(null);
  /** Chosen with a tap, waiting for a place. */
  const [armed, setArmed] = useState<Tool | null>(null);
  const [drag, setDrag] = useState<{ tool: Tool; x: number; y: number; from: { x: number; y: number }; moved: boolean } | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const [selected, setSelected] = useState<Selection | null>(null);
  /** While a shelf or partition is dragged. It is saved when let go. */
  const [moving, setMoving] = useState<{ divider: Divider; product: CustomProduct } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  /** A drag ends in a click on its button, which shouldn't choose the part. */
  const wasDragged = useRef(false);
  const [past, setPast] = useState<CustomProduct['options']['root'][]>([]);

  const shown = moving?.product ?? product;
  const plan = planOf(shown, settings);
  /** Of the boards, as the space inside starts after one. */
  const thickness = plan?.sections.get(product.options.root.id)?.x ?? 18;

  /** Only a layout that can be made is kept, or there would be nothing left to edit. */
  const save = (next: CustomProduct) => {
    if (next === product) {
      setMessage('There is no room for that here.');
      return false;
    }
    // Something missing in Setup is reported on the card, and can still be put right.
    const problem = planOf(next, settings) ? null : productProblem(next, settings);
    setMessage(problem);
    if (problem) return false;
    setPast([...past, product.options.root].slice(-UNDO_STEPS));
    onChange(next);
    return true;
  };
  const undo = () => {
    const root = past.at(-1)!;
    setPast(past.slice(0, -1));
    setSelected(null);
    setMessage(null);
    onChange({ ...product, options: { ...product.options, root } });
  };
  const empty = () => {
    setSelected(null);
    save({ ...product, options: { ...product.options, root: { id: newRecord().id, size: 1 } } });
  };

  /** From the screen to mm in the drawing. */
  const toDrawing = (clientX: number, clientY: number) => {
    const matrix = svg.current!.getScreenCTM()!.inverse();
    const point = new DOMPoint(clientX, clientY).matrixTransform(matrix);
    return { x: point.x, y: point.y };
  };

  const dropAt = (tool: Tool, x: number, y: number, on: Plan, exact = true): Drop | null => {
    const inside = on.sections.get(product.options.root.id)!;
    // Also on the outside boards of the unit
    if (!contains({ x: 0, y: 0, width: product.width, height: product.height }, x, y)) return null;
    // On a shelf or partition, the nearest opening
    const sectionId = nearest(on, Math.min(inside.x + inside.width, Math.max(inside.x, x)), Math.min(inside.y + inside.height, Math.max(inside.y, y)));
    const area = on.sections.get(sectionId)!;
    if (tool === 'shelf' || tool === 'partition') {
      const upright = tool === 'partition';
      const [from, to] = upright ? [area.x, area.x + area.width] : [area.y, area.y + area.height];
      const middle = exact ? snap(upright ? x : y, from, to, thickness, units.unit) : (from + to) / 2;
      const at = Math.min(to - thickness / 2, Math.max(from + thickness / 2, middle));
      const start = at - thickness / 2;
      return {
        sectionId, at: at - from,
        shown: upright ? { ...area, x: start, width: thickness } : { ...area, y: start, height: thickness },
        spaces: [Math.round(start - from), Math.round(to - start - thickness)],
      };
    }
    if (tool === 'hinged' || tool === 'sliding') {
      const target = frontTarget(product, sectionId, tool);
      const section = pathTo(product.options.root, target.id).at(-1)!;
      const ids = target.from === undefined
        ? [target.id]
        : section.split!.sections.slice(target.from, target.to! + 1).map((s) => s.id);
      return { sectionId, at: 0, shown: around(ids.map((id) => on.sections.get(id)!)) };
    }
    return { sectionId, at: 0, shown: area };
  };

  const place = (tool: Tool, { sectionId, at }: Drop) => {
    setArmed(null);
    setDrop(null);
    let select: Selection = { type: 'section', id: sectionId };
    let next = product;
    if (tool === 'shelf' || tool === 'partition') {
      next = addDivider(product, settings, sectionId, tool === 'shelf' ? 'rows' : 'columns', at, newRecord);
    } else if (tool === 'hinged' || tool === 'sliding') {
      const added = addFront(product, settings, sectionId, tool, newRecord);
      next = added.product;
      select = { type: 'section', id: added.sectionId };
    } else if (tool === 'drawers') next = setDrawers(product, settings, sectionId);
    else if (tool === 'rod') next = setRod(product, sectionId, true);
    else next = clearSection(product, sectionId);
    if (save(next)) setSelected(select);
  };

  const toolEvents = (tool: Tool) => ({
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      wasDragged.current = false;
      const at = { x: event.clientX, y: event.clientY };
      setDrag({ tool, ...at, from: at, moved: false });
    },
    onPointerMove: (event: PointerEvent) => {
      if (!drag || !plan) return;
      const { clientX: x, clientY: y } = event;
      const moved = drag.moved || Math.hypot(x - drag.from.x, y - drag.from.y) > TAP;
      setDrag({ ...drag, x, y, moved });
      const point = toDrawing(x, y);
      setDrop(moved ? dropAt(tool, point.x, point.y, plan) : null);
    },
    onPointerUp: () => {
      wasDragged.current = drag?.moved ?? false;
      if (drag?.moved && drop) place(tool, drop);
      if (drag?.moved) {
        setArmed(null);
        setDrop(null);
      }
      setDrag(null);
    },
    onPointerCancel: () => {
      setDrag(null);
      setDrop(null);
    },
    onClick: () => {
      if (wasDragged.current) {
        wasDragged.current = false;
        return;
      }
      setMessage(null);
      setArmed(armed === tool ? null : tool);
    },
  });

  const dividerEvents = (divider: Divider) => {
    const { splitId, index, kind } = divider;
    const upright = kind === 'partition';
    const moveTo = (at: number) => moveDivider(product, settings, splitId, index, at - divider.start);
    return {
      onPointerDown: (event: PointerEvent<SVGRectElement>) => {
        if (event.button !== 0 || armed) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        setSelected({ type: 'divider', splitId, index });
        setMessage(null);
        setMoving({ divider, product });
      },
      onPointerMove: (event: PointerEvent) => {
        if (!moving) return;
        const { x, y } = toDrawing(event.clientX, event.clientY);
        const { from, to, start } = moving.divider;
        const at = snap(upright ? x : y, from, to, thickness, units.unit);
        const next = moveDivider(product, settings, splitId, index, at - start);
        if (planOf(next, settings)) setMoving({ ...moving, product: next });
      },
      onPointerUp: () => {
        if (moving && moving.product !== product) save(moving.product);
        setMoving(null);
      },
      onPointerCancel: () => setMoving(null),
      onFocus: () => setSelected({ type: 'divider', splitId, index }),
      onKeyDown: (event: KeyboardEvent) => {
        const by = { ArrowLeft: upright ? -1 : 0, ArrowRight: upright ? 1 : 0, ArrowUp: upright ? 0 : -1, ArrowDown: upright ? 0 : 1 }[event.key];
        const middle = upright ? divider.x + divider.width / 2 : divider.y + divider.height / 2;
        if (by) save(moveTo(middle + by * KEY_STEP));
        else if (event.key === 'Delete' || event.key === 'Backspace') {
          if (save(removeDivider(product, settings, splitId, index))) setSelected(null);
        } else return;
        event.preventDefault();
      },
    };
  };

  const { width, height } = product;
  const scale = Math.min(MOST.width / width, MOST.height / height);
  const tool = drag?.moved ? drag.tool : armed;
  const movingDivider = moving && plan?.dividers.find((d) => d.splitId === moving.divider.splitId && d.index === moving.divider.index);
  const spaces = movingDivider
    ? dividerSpaces(movingDivider)
    : drop?.spaces && { sizes: drop.spaces, box: drop.shown, upright: tool === 'partition' };

  return (
    <div className="builder">
      <div className="builder__tools" role="group" aria-label="Parts to drag into the drawing">
        {TOOLS.map(({ tool: id, name }) => (
          <button
            key={id} type="button" className={`builder__tool${armed === id ? ' builder__tool--armed' : ''}`}
            aria-pressed={armed === id} disabled={!plan} {...toolEvents(id)}
          >
            <ToolIcon tool={id} />
            {name}
          </button>
        ))}
      </div>
      <p className="builder__help" role="status">
        {armed ? `Now tap where the ${TOOLS.find((t) => t.tool === armed)!.name.toLowerCase()} should go.` : 'Drag a part into the drawing. Drag shelves and partitions to move them.'}
      </p>

      <div className="builder__stage">
        <svg
          ref={svg} className={`builder__drawing ${colour}${armed ? ' builder__drawing--armed' : ''}`}
          viewBox={`-12 -12 ${width + 24} ${height + 24}`} width={(width + 24) * scale} height={(height + 24) * scale}
          role="group" aria-label="Front view. Choose an opening, shelf or partition to change it."
        >
          <SketchShapes product={shown} settings={settings} />
          {plan?.leaves.map((id, i) => {
            const area = plan.sections.get(id)!;
            const isSelected = selected?.type === 'section' && selected.id === id;
            return (
              <rect
                key={id} className={`builder__opening${isSelected ? ' builder__opening--selected' : ''}`} {...area}
                role="button" tabIndex={0} aria-label={`Opening ${i + 1}, ${units.sizesWithUnit(area.width, area.height)}`} aria-pressed={isSelected}
                onClick={(event) => {
                  if (!armed) return setSelected({ type: 'section', id });
                  const { x, y } = toDrawing(event.clientX, event.clientY);
                  const to = dropAt(armed, x, y, plan);
                  if (to) place(armed, to);
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return;
                  event.preventDefault();
                  if (!armed) return setSelected({ type: 'section', id });
                  const to = dropAt(armed, area.x + area.width / 2, area.y + area.height / 2, plan, false);
                  if (to) place(armed, to);
                }}
                onPointerMove={(event) => {
                  if (!armed || drag) return;
                  const { x, y } = toDrawing(event.clientX, event.clientY);
                  setDrop(dropAt(armed, x, y, plan));
                }}
                onPointerLeave={() => !drag && setDrop(null)}
              />
            );
          })}
          {selected?.type === 'section' && !plan?.leaves.includes(selected.id) && plan?.sections.has(selected.id) && (
            <rect className="builder__group" {...plan.sections.get(selected.id)!} />
          )}
          {!armed && plan?.dividers.map((divider) => {
            const { splitId, index, kind, from, to } = divider;
            const isSelected = selected?.type === 'divider' && selected.splitId === splitId && selected.index === index;
            const upright = kind === 'partition';
            // Easier to grab than a board of 18 mm
            const extra = Math.max(0, 14 / scale - (upright ? divider.width : divider.height) / 2);
            const grip = upright
              ? { x: divider.x - extra / 2, y: divider.y, width: divider.width + extra, height: divider.height }
              : { x: divider.x, y: divider.y - extra / 2, width: divider.width, height: divider.height + extra };
            return (
              <g key={`${splitId} ${index}`}>
                <rect className={`builder__board${isSelected ? ' builder__board--selected' : ''}`} x={divider.x} y={divider.y} width={divider.width} height={divider.height} />
                <rect
                  className={`builder__grip builder__grip--${kind}`} {...grip}
                  role="slider" tabIndex={0} aria-orientation={upright ? 'horizontal' : 'vertical'}
                  aria-label={`${upright ? 'Partition' : 'Shelf'}. Arrow keys move it, Delete takes it out.`}
                  aria-valuemin={0} aria-valuemax={to - from}
                  aria-valuenow={Math.round((upright ? divider.x : divider.y) - from)}
                  aria-valuetext={`${units.withUnit(Math.round((upright ? divider.x : divider.y) - from))} ${upright ? 'from the left' : 'from the top'}`}
                  {...dividerEvents(divider)}
                />
              </g>
            );
          })}
          {drop && <rect className="builder__drop" {...drop.shown} />}
          {spaces && <SpaceLabels {...spaces} text={units.size} textSize={15 / scale} />}
        </svg>
      </div>

      <div className="row">
        <Button disabled={past.length === 0} onClick={undo}>Undo</Button>
        <Button disabled={!product.options.root.split && !product.options.root.front && !product.options.root.drawers && !product.options.root.rod} onClick={empty}>Empty the unit</Button>
      </div>
      {!plan && <Notice tone="error">The layout doesn’t fit in this size. Make the unit larger, undo, or empty it.</Notice>}
      {message && <Notice tone="warning">{message}</Notice>}
      {plan && <BuilderPanel product={product} settings={settings} plan={plan} selected={selected} onSelect={setSelected} onChange={save} />}

      {drag?.moved && (
        <div className="builder__ghost" style={{ left: drag.x, top: drag.y }}>
          <ToolIcon tool={drag.tool} />
          {TOOLS.find((t) => t.tool === drag.tool)!.name}
        </div>
      )}
    </div>
  );
}

function dividerSpaces(divider: Divider) {
  const upright = divider.kind === 'partition';
  const [start, thickness] = upright ? [divider.x, divider.width] : [divider.y, divider.height];
  const sizes: [number, number] = [Math.round(start - divider.from), Math.round(divider.to - start - thickness)];
  return { sizes, box: divider, upright };
}

/** The clear space on both sides of a shelf or partition, while it is dragged. */
function SpaceLabels({ sizes: [before, after], box, upright, text, textSize }: {
  sizes: [number, number];
  box: Rect;
  upright: boolean;
  text: (mm: number) => string;
  textSize: number;
}) {
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const at = upright
    ? [{ x: box.x - before / 2, y: middle.y }, { x: box.x + box.width + after / 2, y: middle.y }]
    : [{ x: middle.x, y: box.y - before / 2 }, { x: middle.x, y: box.y + box.height + after / 2 }];
  return at.map((point, i) => (
    <text key={i} className="builder__space" fontSize={textSize} strokeWidth={textSize / 3} x={point.x} y={point.y + textSize * 0.35}>
      {text(i === 0 ? before : after)}
    </text>
  ));
}
