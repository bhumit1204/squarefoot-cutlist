import { allocate } from '../costing/allocate';
import { backDimension, backPlace, productContext } from '../products/context';
import {
  ALL_EDGES, FRONT_EDGE, rodAt, type Box, type Part, type Place, type ProductLayout,
} from '../products/part';
import type { CustomProduct, HardwareUse, Mm, Section, Settings } from '../types';
import { hasOverlay } from './tree';

/** How far a front goes over the board at one side of an opening, and the gap it keeps there. */
interface Edge {
  cover: number;
  gap: number;
}
interface Edges {
  left: Edge;
  right: Edge;
  top: Edge;
  bottom: Edge;
}

/** The clear opening of a section. */
interface Opening {
  x: number;
  y: number;
  width: Mm;
  height: Mm;
}

interface Area extends Opening {
  edges: Edges;
  /** Behind a door, so that drawers get a front of their own inside. */
  behind: boolean;
  /** Where the front of anything inside is. Further back behind sliding doors. */
  frontZ: number;
}

export interface CustomLayout extends ProductLayout {
  /** Where each section is, for the drag-and-drop view. */
  openings: Map<string, Opening>;
}

/** The order in the cut list. */
const ORDER = [
  'side', 'top', 'frontRail', 'rearRail', 'bottom', 'partition', 'shelf', 'plinth', 'back', 'door', 'slidingDoor',
  'drawerFront', 'drawerSide', 'drawerEnd', 'drawerBottom',
];

/** A box with anything inside: every board, joint and fitting follows from its sections. */
export function customLayout(product: CustomProduct, settings: Settings): CustomLayout {
  const { root, top, plinth, rodId, channelId, slidingId } = product.options;
  const c = productContext(product, settings, hasOverlay(root));
  const { rules } = c;
  const t = c.carcass.thickness;
  const gap = rules.doorGap;
  const plinthHeight = plinth ? rules.plinthHeight : 0;
  const boxHeight = product.height - plinthHeight;
  const innerHeight = boxHeight - 2 * t;
  const innerY = plinthHeight + t;
  const sideHeight = top === 'over' ? product.height - t : product.height;

  const parts: (Part & { kind: string })[] = [];
  const hinged: ProductLayout['hinged'] = [];
  const rods: Box[] = [];
  const openings: CustomLayout['openings'] = new Map();
  const fittings = new Map<string, HardwareUse>();
  let handles = 0;

  const fit = (hardwareId: string, quantity: number, length?: Mm) => {
    const key = `${hardwareId} ${length}`;
    const before = fittings.get(key)?.quantity ?? 0;
    fittings.set(key, { hardwareId, quantity: before + quantity, ...(length !== undefined && { length }) });
  };
  /** Pieces of the same kind and size share a line. It is named after the first section that has one. */
  const add = (kind: string, id: string, part: Omit<Part, 'key'>) => {
    const same = parts.find((p) => p.kind === kind && p.length === part.length && p.width === part.width);
    if (same) same.places.push(...part.places);
    else parts.push({ ...part, kind, key: id ? `${kind}-${id}` : kind });
  };
  const mustFit = (what: string, ...sizes: number[]) => {
    if (sizes.some((size) => size <= 0)) throw new Error(`${product.name}: too small, there is no room for ${what}`);
  };

  const addCarcass = () => {
    const upright = (x: number): Place => ({ x, y: 0, z: c.carcassZ, width: t, height: sideHeight, depth: c.carcassDepth });
    const across = (y: number): Place => ({ x: t, y, z: c.carcassZ, width: c.innerWidth, height: t, depth: c.carcassDepth });
    const topY = product.height - t;
    add('side', '', { name: 'Side', board: 'carcass', length: sideHeight, width: c.carcassDepth, places: [upright(0), upright(product.width - t)], banded: FRONT_EDGE });
    if (top === 'between') {
      add('top', '', { name: 'Top', board: 'carcass', length: c.innerWidth, width: c.carcassDepth, places: [across(topY)], banded: FRONT_EDGE });
    } else if (top === 'over') {
      const depth = product.depth - (rules.backMethod === 'overlay' ? c.back.thickness : 0);
      add('top', '', { name: 'Top', board: 'carcass', length: product.width, width: depth, places: [{ x: 0, y: topY, z: product.depth - depth, width: product.width, height: t, depth }], banded: ['l1', 'w1', 'w2'] });
    } else {
      const rail = (z: number): Place => ({ x: t, y: topY, z, width: c.innerWidth, height: t, depth: rules.railWidth });
      add('frontRail', '', { name: 'Top rail (front)', board: 'carcass', length: c.innerWidth, width: rules.railWidth, places: [rail(c.frontZ - rules.railWidth)], banded: FRONT_EDGE });
      add('rearRail', '', { name: 'Top rail (rear)', board: 'carcass', length: c.innerWidth, width: rules.railWidth, places: [rail(c.usableZ)] });
    }
    add('bottom', '', { name: 'Bottom', board: 'carcass', length: c.innerWidth, width: c.carcassDepth, places: [across(plinthHeight)], banded: FRONT_EDGE });
    if (plinthHeight > 0) {
      add('plinth', '', { name: 'Plinth', board: 'carcass', length: c.innerWidth, width: plinthHeight, places: [{ x: t, y: 0, z: c.frontZ - t, width: c.innerWidth, height: plinthHeight, depth: t }] });
    }
    // Between rails, the back goes up to the top. There is nothing to groove it into there.
    const backInner = top === 'rails' ? innerHeight + t : innerHeight;
    const height = backDimension(rules, backInner, boxHeight, top === 'rails' ? 1 : 2);
    const width = backDimension(rules, c.innerWidth, product.width);
    add('back', '', { name: 'Back', board: 'back', length: height, width, places: [backPlace(c, product.width, width, height, innerY, plinthHeight)] });
  };

  /** Doors or drawer fronts over the opening and the boards around it. */
  const overlay = ({ x, y, width, height, edges }: Area) => {
    const left = x - edges.left.cover + edges.left.gap;
    const bottom = y - edges.bottom.cover + edges.bottom.gap;
    return {
      x: left, y: bottom,
      width: x + width + edges.right.cover - edges.right.gap - left,
      height: y + height + edges.top.cover - edges.top.gap - bottom,
    };
  };

  const addHinged = (section: Section, area: Area, doors: number, hinge: 'left' | 'right') => {
    const cover = overlay(area);
    const width = Math.floor((cover.width - (doors - 1) * gap) / doors);
    const height = Math.floor(cover.height);
    mustFit('a door', width, height);
    add('door', section.id, {
      name: 'Door', board: 'shutter', length: height, width, banded: ALL_EDGES,
      places: Array.from({ length: doors }, (_, i) => ({
        x: cover.x + i * (width + gap), y: cover.y, z: c.frontZ, width, height, depth: c.shutter.thickness, handle: true,
        opens: doors === 1 ? hinge : i === 0 ? 'left' : 'right',
      })),
    });
    hinged.push({ height, count: doors });
    handles += doors;
  };

  const addSliding = (section: Section, area: Area, doors: number) => {
    const thickness = c.shutter.thickness;
    if (rules.slidingDepth < 2 * thickness) {
      throw new Error(`${product.name}: the depth for sliding doors in Setup is too small for two doors behind each other`);
    }
    const width = Math.ceil((area.width + (doors - 1) * rules.slidingOverlap) / doors);
    const height = area.height - rules.slidingHeightGap;
    mustFit('a sliding door', width, height);
    const step = (area.width - width) / (doors - 1);
    add('slidingDoor', section.id, {
      name: 'Sliding door', board: 'shutter', length: height, width, banded: ALL_EDGES,
      places: Array.from({ length: doors }, (_, i) => ({
        x: area.x + i * step, y: area.y + rules.slidingHeightGap / 2,
        // Every second door runs in the rear track.
        z: area.frontZ - (i % 2 === 0 ? thickness : rules.slidingDepth / 2 + thickness),
        width, height, depth: thickness, handle: true, opens: { slide: i === 0 ? step : i === doors - 1 ? -step : 0 },
      })),
    });
    fit(slidingId, doors);
    handles += doors;
  };

  const addDrawers = (section: Section, area: Area, count: number) => {
    const cover = area.behind
      ? { x: area.x + gap, y: area.y + gap, width: area.width - 2 * gap, height: area.height - 2 * gap }
      : overlay(area);
    const frontWidth = Math.floor(cover.width);
    const frontHeight = Math.floor((cover.height - (count - 1) * gap) / count);
    mustFit('a drawer front', frontWidth, frontHeight);

    // A drawer behind a door has its front inside the carcass, so the box is shorter.
    const boxFront = area.behind ? area.frontZ - c.shutter.thickness : area.frontZ;
    const step = rules.drawerDepthStep;
    const length = Math.floor((boxFront - c.usableZ - rules.drawerRearGap) / step) * step;
    const width = area.width - 2 * rules.drawerSideGap;
    const height = Math.floor(area.height / count) - rules.drawerHeightGap;
    const inside = width - 2 * t;
    mustFit('a drawer box', length, height, inside, length - 2 * t);
    const into = 2 * rules.drawerGrooveDepth - rules.backClearance;
    const bottomWidth = inside + into;
    const bottomLength = length - 2 * t + into;

    // Counted from the top, like the shelves.
    const each = Array.from({ length: count }, (_, i) => ({
      frontY: cover.y + cover.height - frontHeight - i * (frontHeight + gap),
      y: area.y + area.height - ((i + 1) * area.height) / count + rules.drawerHeightGap / 2,
    }));
    const x = area.x + rules.drawerSideGap;
    const z = boxFront - length;
    const opens = 'pull';
    add('drawerFront', section.id, {
      name: 'Drawer front', board: 'shutter', length: frontHeight, width: frontWidth, banded: ALL_EDGES,
      grain: frontWidth > frontHeight ? 'width' : 'length',
      places: each.map(({ frontY }) => ({ x: cover.x, y: frontY, z: boxFront, width: frontWidth, height: frontHeight, depth: c.shutter.thickness, opens, handle: true })),
    });
    add('drawerSide', section.id, {
      name: 'Drawer side', board: 'carcass', length, width: height, banded: FRONT_EDGE,
      places: each.flatMap(({ y }) => [x, x + width - t].map((left) => ({ x: left, y, z, width: t, height, depth: length, opens }) as const)),
    });
    add('drawerEnd', section.id, {
      name: 'Drawer end', board: 'carcass', length: inside, width: height, banded: FRONT_EDGE,
      places: each.flatMap(({ y }) => [z, z + length - t].map((rear) => ({ x: x + t, y, z: rear, width: inside, height, depth: t, opens }) as const)),
    });
    add('drawerBottom', section.id, {
      name: 'Drawer bottom', board: 'back', length: bottomWidth, width: bottomLength,
      places: each.map(({ y }) => ({
        x: x + (width - bottomWidth) / 2, y: y + 10, z: z + (length - bottomLength) / 2,
        width: bottomWidth, height: c.back.thickness, depth: bottomLength, opens,
      })),
    });
    fit(channelId, count);
    handles += count;
  };

  const walk = (section: Section, outer: Area): void => {
    mustFit('everything inside', outer.width, outer.height);
    const { x, y, width, height } = outer;
    openings.set(section.id, { x, y, width, height });
    let area = outer;
    if (section.front && !outer.behind) {
      if (section.front.kind === 'hinged') {
        addHinged(section, outer, section.front.doors, section.front.hinge ?? 'left');
        area = { ...outer, behind: true };
      } else {
        addSliding(section, outer, section.front.doors);
        area = { ...outer, behind: true, frontZ: outer.frontZ - rules.slidingDepth };
      }
    }
    const depth = area.frontZ - c.usableZ;
    mustFit('anything behind the doors', depth - rules.shelfSetback);

    if (!section.split) {
      if (section.drawers) addDrawers(section, area, section.drawers);
      if (section.rod) {
        rods.push(rodAt(x, width, y + height, c.usableZ, depth));
        fit(rodId, 1, width);
      }
      return;
    }

    const { into, sections } = section.split;
    const columns = into === 'columns';
    const room = (columns ? width : height) - (sections.length - 1) * t;
    mustFit('everything inside', room);
    const sizes = allocate(room, sections.map((s) => s.size));
    // The board between two sections is shared if both have fronts. A front next to an open section covers it all.
    const covered = sections.map((s) => !area.behind && hasOverlay(s));
    const shared = (i: number, neighbour: number): Edge =>
      covered[i] && covered[neighbour] ? { cover: t / 2, gap: gap / 2 } : { cover: t, gap };

    let at = 0; // From the left, or from the top
    sections.forEach((child, i) => {
      const size = sizes[i]!;
      const before = i > 0 ? shared(i, i - 1) : columns ? area.edges.left : area.edges.top;
      const after = i < sections.length - 1 ? shared(i, i + 1) : columns ? area.edges.right : area.edges.bottom;
      walk(child, {
        ...area,
        ...(columns ? { x: x + at, width: size } : { y: y + height - at - size, height: size }),
        edges: columns ? { ...area.edges, left: before, right: after } : { ...area.edges, top: before, bottom: after },
      });
      at += size + t;
      if (i === sections.length - 1) return;
      const next = sections[i + 1]!.id;
      if (columns) {
        add('partition', next, { name: 'Partition', board: 'carcass', length: height, width: depth, places: [{ x: x + at - t, y, z: c.usableZ, width: t, height, depth }], banded: FRONT_EDGE });
      } else {
        const length = width - rules.shelfClearance;
        const shelfDepth = depth - rules.shelfSetback;
        mustFit('a shelf', length);
        add('shelf', next, { name: 'Shelf', board: 'carcass', length, width: shelfDepth, places: [{ x: x + rules.shelfClearance / 2, y: y + height - at, z: c.usableZ, width: length, height: t, depth: shelfDepth }], grain: c.shelfGrain, banded: FRONT_EDGE });
      }
    });
  };

  addCarcass();
  const outside: Edge = { cover: t, gap };
  walk(root, {
    x: t, y: innerY, width: c.innerWidth, height: innerHeight, behind: false, frontZ: c.frontZ,
    // Under a top that lies over the sides, fronts stop below it.
    edges: { left: outside, right: outside, bottom: outside, top: top === 'over' ? { cover: 0, gap } : outside },
  });

  return {
    parts: parts
      .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))
      .map(({ kind: _, ...part }) => part),
    hinged, handles, rods, hardware: [...fittings.values()], openings,
  };
}

