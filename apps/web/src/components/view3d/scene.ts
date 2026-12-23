import type { Place } from '@squarefoot/core';
import {
  AmbientLight, Box3, BoxGeometry, BufferGeometry, CylinderGeometry, DirectionalLight, EdgesGeometry, Group, LineBasicMaterial,
  LineSegments, Material, Mesh, MeshLambertMaterial, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer,
} from 'three';

/** One block to show. */
export interface Block {
  id: string;
  place: Place;
  colour: string;
}

export interface SceneItem {
  id: string;
  width: number;
  height: number;
  depth: number;
  blocks: Block[];
  rods: Omit<Place, 'opens' | 'handle'>[];
}

export interface SceneContent {
  /** Units next to each other. */
  items: SceneItem[];
  /** If given, these blocks stand out and the rest is see-through. */
  highlighted: ReadonlySet<string> | null;
}

const HIGHLIGHT = '#e0571b';
const LINE = '#4a443a';
const METAL = '#8d9299';
const FIELD_OF_VIEW = 32;
const OPEN_ANGLE = 1.75;
const ANIMATION_MS = 350;
const LIMITS = { up: 0.15, down: 1.65, near: 0.45, far: 2.5 };

interface Moving {
  group: Group;
  place: Place;
}

/** The 3D picture on one canvas. It is only drawn again when something changes. */
export class ProductScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 10, 100_000);
  private content = new Group();
  private moving: Moving[] = [];
  private readonly centre = new Vector3();
  private radius = 1000;
  /** Around, down from straight above, and the distance as a share of the one that fits. */
  private around = 0.55;
  private down = 1.22;
  private distance = 1;
  /** 0 closed, 1 open. */
  private openness = 0;
  private frame = 0;
  private animation = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.scene.add(new AmbientLight('#ffffff', 1.9), this.content);
    // Fixed to the camera, so that the side that is looked at is never dark.
    const light = new DirectionalLight('#ffffff', 1.7);
    light.position.set(-0.6, 0.9, 1);
    this.camera.add(light, light.target);
    light.target.position.set(0, 0, -1);
    this.scene.add(this.camera);
  }

  setSize(width: number, height: number): void {
    if (width === 0 || height === 0) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.draw();
  }

  setContent({ items, highlighted }: SceneContent): void {
    this.clear();
    let x = 0;
    for (const item of items) {
      const group = new Group();
      group.position.x = x;
      x += item.width + 300;
      for (const block of item.blocks) group.add(this.makeBlock(block, item.depth, highlighted));
      for (const rod of item.rods) group.add(makeRod(rod, highlighted !== null));
      this.content.add(group);
    }
    // The frame of the units. The camera steps back for doors that are open.
    const box = new Box3(
      new Vector3(0, 0, 0),
      new Vector3(Math.max(1, x - 300), Math.max(1, ...items.map((i) => i.height)), Math.max(1, ...items.map((i) => i.depth))),
    );
    box.getCenter(this.centre);
    this.radius = box.getSize(new Vector3()).length() / 2;
    this.place();
    this.draw();
  }

  private makeBlock({ id, place, colour }: Block, depth: number, highlighted: SceneContent['highlighted']): Group {
    const stands = highlighted?.has(id) ?? false;
    const faint = highlighted !== null && !stands;
    const geometry = new BoxGeometry(place.width, place.height, place.depth);
    const mesh = new Mesh(geometry, new MeshLambertMaterial({
      color: stands ? HIGHLIGHT : colour, transparent: faint, opacity: faint ? 0.1 : 1, depthWrite: !faint,
      // Keeps the edges in front of the faces they belong to
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    }));
    mesh.userData.id = id;
    const lines = new LineSegments(new EdgesGeometry(geometry), new LineBasicMaterial({
      color: LINE, transparent: true, opacity: faint ? 0.18 : 0.65,
    }));
    const body = new Group();
    body.add(mesh, lines);

    // Turns around the hinge, or else moves from its own corner.
    const pivotX = place.opens === 'right' ? place.x + place.width : place.x;
    body.position.set(place.x + place.width / 2 - pivotX, place.height / 2, place.depth / 2);
    const group = new Group();
    group.position.set(pivotX, place.y, place.z);
    group.add(body);
    group.userData = { x: pivotX, z: place.z, pull: depth * 0.55 };
    if (place.handle && !faint) body.add(makeHandle(place));
    if (place.opens) this.moving.push({ group, place });
    return group;
  }

  /** Puts doors and drawers as far open as `openness` says. */
  private place(): void {
    const t = this.openness;
    for (const { group, place: { opens } } of this.moving) {
      const { x, z, pull } = group.userData as { x: number; z: number; pull: number };
      if (opens === 'left') group.rotation.y = -OPEN_ANGLE * t;
      else if (opens === 'right') group.rotation.y = OPEN_ANGLE * t;
      else if (opens === 'pull') group.position.z = z + pull * t;
      else if (opens) group.position.x = x + opens.slide * t;
    }
  }

  setOpen(open: boolean, animate: boolean): void {
    cancelAnimationFrame(this.animation);
    const from = this.openness;
    const to = open ? 1 : 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = animate ? Math.min(1, Math.max(0, now - start) / ANIMATION_MS) : 1;
      this.openness = from + (to - from) * (1 - (1 - t) ** 3);
      this.place();
      this.draw();
      if (t < 1) this.animation = requestAnimationFrame(step);
    };
    step(start);
  }

  turn(around: number, down: number): void {
    this.around -= around;
    this.down = Math.min(LIMITS.down, Math.max(LIMITS.up, this.down - down));
    this.draw();
  }

  zoom(factor: number): void {
    this.distance = Math.min(LIMITS.far, Math.max(LIMITS.near, this.distance * factor));
    this.draw();
  }

  /** The block at a point of the canvas, given from 0 to 1 from the top left. */
  blockAt(x: number, y: number): string | null {
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), this.camera);
    const hit = ray.intersectObject(this.content, true).find(({ object }) => object instanceof Mesh && object.userData.id);
    return (hit?.object.userData.id as string | undefined) ?? null;
  }

  private draw(): void {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      // Fits a ball around the unit, both ways.
      const half = Math.atan(Math.tan((FIELD_OF_VIEW * Math.PI) / 360) * Math.min(1, this.camera.aspect));
      const away = (this.radius / Math.sin(half)) * this.distance * (this.moving.length > 0 ? 1 + 0.25 * this.openness : 1);
      this.camera.position.setFromSphericalCoords(away, this.down, this.around).add(this.centre);
      this.camera.lookAt(this.centre);
      this.camera.near = away / 50;
      this.camera.far = away * 5;
      this.camera.updateProjectionMatrix();
      this.renderer.render(this.scene, this.camera);
    });
  }

  private clear(): void {
    this.content.traverse((object) => {
      if (!(object instanceof Mesh || object instanceof LineSegments)) return;
      (object.geometry as BufferGeometry).dispose();
      (object.material as Material).dispose();
    });
    this.content.clear();
    this.moving = [];
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    cancelAnimationFrame(this.animation);
    this.clear();
    this.renderer.dispose();
  }
}

function makeRod({ x, y, z, width, height, depth }: SceneItem['rods'][number], faint: boolean): Mesh {
  const mesh = new Mesh(
    new CylinderGeometry(height / 2, height / 2, width, 16),
    new MeshLambertMaterial({ color: METAL, transparent: faint, opacity: faint ? 0.2 : 1 }),
  );
  mesh.rotation.z = Math.PI / 2;
  mesh.position.set(x + width / 2, y + height / 2, z + depth / 2);
  return mesh;
}

function makeHandle({ width, height, depth, opens }: Place): Mesh {
  const flat = opens === 'pull';
  const long = Math.min(160, (flat ? width : height) * 0.3);
  const mesh = new Mesh(
    new BoxGeometry(flat ? long : 12, flat ? 12 : long, 22), new MeshLambertMaterial({ color: METAL }),
  );
  const side = opens === 'left' ? 1 : opens === 'right' ? -1 : typeof opens === 'object' && opens.slide < 0 ? 1 : -1;
  mesh.position.set(flat ? 0 : side * (width / 2 - Math.min(45, width * 0.12)), 0, depth / 2 + 11);
  return mesh;
}
