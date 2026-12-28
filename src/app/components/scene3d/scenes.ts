/**
 * Gli oggetti di design/landing-3d.py, ricostruiti in tempo reale.
 * Misure, colori, luci e inquadratura sono le stesse: il canvas si sovrappone
 * all'immagine renderizzata senza salti. Se cambi un oggetto qui, cambialo anche là.
 */
import {
  AmbientLight,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  Path,
  Scene,
  Shape,
  Vector2,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type SceneName =
  | "brace-left"
  | "brace-right"
  | "step-1"
  | "step-2"
  | "step-3"
  | "drawer"
  | "extension";

/** Valori già ammorbiditi dalle molle, da 0 a 1 (px e py da -1 a 1). */
export interface Pose {
  px: number;
  py: number;
  /** Avanzamento dell'animazione propria dell'oggetto: 1 = come nell'immagine. */
  play: number;
  hover: number;
}

export interface BuiltScene {
  scene: Scene;
  /** Da dove guarda la camera. */
  view: Vector3;
  apply: (pose: Pose) => void;
}

const RED = new Color("#ef4444");
const GREEN = new Color("#10b981");

const material = (color: string, roughness = 0.42) => new MeshStandardMaterial({ color, roughness });

const materials = () => ({
  green: material("#10b981"),
  brand: material("#07a673", 0.28),
  red: material("#ef4444"),
  slab: material("#334155", 0.5),
  groove: material("#1e293b", 0.7),
  line: material("#94a3b8"),
  body: material("#dbe2ea", 0.5),
  paper: material("#ffffff", 0.6),
  ink: material("#b6c1cf", 0.6),
  amber: material("#fbbf24"),
});
type Mats = ReturnType<typeof materials>;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const smooth = (n: number) => {
  const t = clamp01(n);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

type Triple = [number, number, number];

function box(parent: Group, size: Triple, at: Triple, mat: MeshStandardMaterial, bevel = 0.05) {
  const mesh = new Mesh(new RoundedBoxGeometry(...size, 4, Math.min(bevel, Math.min(...size) * 0.49)), mat);
  mesh.position.set(...at);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Come box, ma scala.x cresce dal bordo sinistro invece che dal centro. */
function growingBox(parent: Group, size: Triple, at: Triple, mat: MeshStandardMaterial, bevel?: number) {
  const mesh = box(parent, size, [at[0] - size[0] / 2, at[1], at[2]], mat, bevel);
  mesh.geometry.translate(size[0] / 2, 0, 0);
  return mesh;
}

function addLights(scene: Scene, view: Vector3, up: Vector3, fillPower: number) {
  scene.add(new AmbientLight("#e6f2ff", 0.6));
  const sky = new HemisphereLight("#f0f7ff", "#8494a8", 1.4);
  sky.position.copy(up);
  scene.add(sky);

  const right = up.clone().cross(view).normalize();
  const top = view.clone().cross(right);
  const place = (x: number, y: number, z: number) =>
    new Vector3().addScaledVector(right, x).addScaledVector(top, y).addScaledVector(view, z).normalize().multiplyScalar(12);

  const key = new DirectionalLight("#ffffff", 2.6);
  key.position.copy(place(-1.1, 1.5, 1.6));
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 5;
  key.shadow.normalBias = 0.03;
  const c = key.shadow.camera;
  c.left = c.bottom = -4.5;
  c.right = c.top = 4.5;
  c.near = 1;
  c.far = 24;
  scene.add(key);

  const fill = new DirectionalLight("#ffffff", fillPower);
  fill.position.copy(place(0.8, 0, 1.6));
  scene.add(fill);
}

/* ── Graffe ─────────────────────────────────────────────── */

const BRACE: Triple[] = [
  [0.8, 0.865, 0],
  [0.355, 0.865, 0.26],
  [0.355, 0.33, 0.24],
  [0.1, 0, 0.15],
  [0.355, -0.33, 0.24],
  [0.355, -0.865, 0.26],
  [0.8, -0.865, 0],
];

/** Spezzata (x, y, raggio) -> linea centrale con gli angoli arrotondati. */
function fillet(points: Triple[]) {
  const first = points[0];
  const last = points[points.length - 1];
  const out = [new Vector2(first[0], first[1])];
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    const p = new Vector2(b[0], b[1]);
    const u = new Vector2(a[0], a[1]).sub(p).normalize();
    const v = new Vector2(c[0], c[1]).sub(p).normalize();
    const half = Math.acos(Math.min(1, Math.max(-1, u.dot(v)))) / 2;
    const center = p.clone().addScaledVector(u.clone().add(v).normalize(), b[2] / Math.sin(half));
    const start = p.clone().addScaledVector(u, b[2] / Math.tan(half)).sub(center);
    const end = p.clone().addScaledVector(v, b[2] / Math.tan(half)).sub(center);
    const a0 = Math.atan2(start.y, start.x);
    const raw = Math.atan2(end.y, end.x) - a0 + Math.PI;
    const sweep = (((raw % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
    for (let k = 0; k <= 24; k++) {
      const ang = a0 + (sweep * k) / 24;
      out.push(new Vector2(center.x + b[2] * Math.cos(ang), center.y + b[2] * Math.sin(ang)));
    }
  }
  out.push(new Vector2(last[0], last[1]));
  return out;
}

/** Tratto spesso con estremità tonde, estruso e smussato: la forma del logo. */
function strokeGeometry(points: Triple[], radius: number, depth: number, bevel: number) {
  const line = fillet(points);
  const r = radius - bevel;
  const normals = line.map((_, i) => {
    const t = line[Math.min(i + 1, line.length - 1)].clone().sub(line[Math.max(i - 1, 0)]).normalize();
    return new Vector2(-t.y, t.x);
  });
  const offset = (i: number, s: number) => line[i].clone().addScaledVector(normals[i], r * s);
  const cap = (center: Vector2, n: Vector2) => {
    const a = Math.atan2(n.y, n.x);
    return Array.from({ length: 23 }, (_, k) => {
      const ang = a - (Math.PI * (k + 1)) / 24;
      return new Vector2(center.x + r * Math.cos(ang), center.y + r * Math.sin(ang));
    });
  };
  const end = line.length - 1;
  const outline = [
    ...line.map((_, i) => offset(i, 1)),
    ...cap(line[end], normals[end]),
    ...line.map((_, i) => offset(end - i, -1)),
    ...cap(line[0], normals[0].clone().negate()),
  ];
  const geometry = new ExtrudeGeometry(new Shape(outline), {
    depth: depth - 2 * bevel,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 8,
  });
  geometry.translate(0, 0, -(depth / 2 - bevel));
  return toCreasedNormals(geometry, 0.7);
}

function brace(root: Group, m: Mats, side: 1 | -1) {
  const mesh = new Mesh(strokeGeometry(BRACE.map(([x, y, r]) => [side * x, y, r]), 0.135, 0.26, 0.06), m.brand);
  // gira attorno al proprio centro, non attorno al titolo
  mesh.geometry.translate(-side * 0.45, 0, 0);
  root.add(mesh);
  const rest = (-24 * Math.PI) / 180 * side;
  return ({ px, py, play }: Pose) => {
    // `play` oltre 1 è il giro completo che parte con un clic
    root.rotation.set(py * 0.42, rest + px * 0.75 + (play - 1) * Math.PI * 2, px * -0.05);
  };
}

/* ── I tre passi ────────────────────────────────────────── */

const ROWS: [number, number][] = [
  [0, 2.5],
  [0.35, 1.9],
  [0.35, 2.7],
  [0.7, 1.6],
  [0, 1.1],
];

function step(root: Group, m: Mats, kind: 1 | 2 | 3) {
  box(root, [4.2, 3.2, 0.34], [0, 0, 0], m.slab, 0.13);
  const bars = ROWS.map(([indent, length], i) => {
    const y = 1.1 - i * 0.55;
    const x = -1.65 + indent + length / 2;
    if (i !== 2) return growingBox(root, [length, 0.3, 0.14], [x, y, 0.23], i === 0 ? m.green : m.line, 0.07);
    box(root, [length + 0.14, 0.4, 0.02], [x, y, 0.172], m.groove, 0.01);
    return kind === 1
      ? growingBox(root, [length, 0.3, 0.14], [x, y, 0.23], m.line, 0.07)
      : growingBox(root, [length, 0.34, 0.24], [x, y, 0.95], m.red, 0.07);
  });
  const third = bars[2];

  return ({ px, py, play, hover }: Pose) => {
    root.rotation.set(py * 0.22, px * 0.12, px * 0.3);
    if (kind === 1) {
      // le righe si scrivono una dopo l'altra
      bars.forEach((bar, i) => (bar.scale.x = Math.max(0.001, smooth(play * 3 - i * 0.5))));
    } else if (kind === 2) {
      // la riga sbagliata esce dalla lastra; al passaggio sale ancora
      third.position.z = lerp(0.23, 0.95, play) + hover * 0.35;
    } else {
      // la riga sbagliata rientra al suo posto e diventa verde
      third.position.z = lerp(1.15, 0.3, play);
      m.red.color.lerpColors(RED, GREEN, smooth(play * 1.6 - 0.5));
    }
  };
}

/* ── Cassetto ───────────────────────────────────────────── */

function roundedRect<T extends Path>(path: T, w: number, h: number, r: number) {
  const [x, y] = [-w / 2, -h / 2];
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y).absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  path.lineTo(x + w, y + h - r).absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  path.lineTo(x + r, y + h).absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(x, y + r).absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}

function drawer(root: Group, m: Mats) {
  // mobile con il vano aperto davanti
  const bevel = 0.05;
  const front = roundedRect(new Shape(), 4 - bevel * 2, 2.1 - bevel * 2, 0.06);
  front.holes.push(roundedRect(new Path(), 3.6 + bevel * 2, 1.7 + bevel * 2, 0.03));
  const shell = new Mesh(
    toCreasedNormals(
      new ExtrudeGeometry(front, { depth: 2.6 - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4 }),
      0.6,
    ),
    m.body,
  );
  shell.geometry.translate(0, 0, -(1.3 - bevel));
  shell.rotation.x = Math.PI / 2;
  shell.castShadow = shell.receiveShadow = true;
  root.add(shell);
  box(root, [3.7, 0.2, 1.8], [0, 1.12, 0], m.groove, 0.02);

  const tray = new Group();
  root.add(tray);
  const y = -2;
  box(tray, [3.5, 2.4, 0.1], [0, y, -0.72], m.slab, 0.03);
  for (const x of [-1.72, 1.72]) box(tray, [0.1, 2.4, 0.95], [x, y, -0.3], m.slab, 0.04);
  box(tray, [4, 0.2, 1.75], [0, y - 1.25, -0.13], m.green, 0.08);
  box(tray, [1.1, 0.16, 0.18], [0, y - 1.43, 0.12], m.paper, 0.08);

  const notes = (
    [
      [-0.25, 0.75, 2.5, "paper", 7],
      [0.3, 0.2, 2.15, "amber", 9],
      [-0.35, -0.35, 1.8, "paper", 11],
    ] as const
  ).map(([x, dy, h, mat, tilt]) => {
    const note = new Group();
    const angle = (-tilt * Math.PI) / 180;
    // il perno è il bordo inferiore, così la nota si alza dal fondo
    note.position.set(x, y + dy - Math.sin(-angle) * (h / 2), -0.66 + (h / 2) * (1 - Math.cos(angle)));
    note.rotation.x = angle;
    box(note, [2.7, 0.08, h], [0, 0, h / 2], m[mat], 0.035);
    box(note, [1.1, 0.05, 0.11], [-0.55, -0.05, h - 0.24], mat === "amber" ? m.slab : m.green, 0.024);
    box(note, [2.1, 0.05, 0.11], [-0.05, -0.05, h - 0.48], mat === "amber" ? m.slab : m.ink, 0.024);
    tray.add(note);
    return { note, z: note.position.z };
  });

  return ({ px, py, play, hover }: Pose) => {
    root.rotation.set(py * 0.12, 0, px * 0.22);
    tray.position.y = (1 - clamp01(play)) * 1.85;
    // le note si abbassano prima di rientrare, altrimenti bucherebbero il mobile
    const tall = lerp(0.42, 1, smooth((play - 0.5) * 2));
    notes.forEach(({ note, z }, i) => {
      note.scale.z = tall;
      note.position.z = z + smooth(hover * 1.6 - i * 0.3) * (0.5 - i * 0.12);
    });
  };
}

/* ── Estensione ─────────────────────────────────────────── */

function extension(root: Group, m: Mats) {
  const f = -0.17;
  box(root, [5, 0.3, 3.5], [0, 0, 0], m.body, 0.12);
  box(root, [4.7, 0.06, 2.65], [0, f, -0.24], m.paper, 0.03);
  [m.red, m.amber, m.green].forEach((mat, i) => box(root, [0.17, 0.1, 0.17], [-2.2 + i * 0.27, f, 1.42], mat, 0.049));
  box(root, [2.6, 0.06, 0.24], [0.1, f, 1.42], m.paper, 0.03);
  for (const [z, length] of [[0.78, 2], [0.5, 1.4], [-1.3, 1.8]])
    box(root, [length, 0.06, 0.13], [-2.1 + length / 2, f - 0.04, z], m.ink, 0.03);
  box(root, [2.6, 0.14, 1.3], [-0.8, f - 0.05, -0.4], m.slab, 0.06);
  for (const [z, length] of [[-0.05, 1.5], [-0.75, 1.2]])
    box(root, [length, 0.08, 0.14], [-1.9 + length / 2, f - 0.14, z], m.line, 0.04);
  const selection = growingBox(root, [2.2, 0.12, 0.24], [-0.8, f - 0.15, -0.4], m.green, 0.05);

  const panel = new Group();
  root.add(panel);
  const x = 2.45;
  const y = -1.05;
  const p = y - 0.12;
  box(panel, [1.95, 0.22, 3.2], [x, y, -0.05], m.green, 0.1);
  box(panel, [1.7, 0.06, 2.45], [x, p, -0.28], m.paper, 0.03);
  box(panel, [0.85, 0.06, 0.13], [x - 0.4, p, 1.24], m.paper, 0.03);
  box(panel, [1.4, 0.08, 0.5], [x, p - 0.04, 0.55], m.slab, 0.04);
  box(panel, [1.1, 0.06, 0.12], [x - 0.05, p - 0.09, 0.55], m.green, 0.03);
  const report = [[0.02, 1.4], [-0.24, 1.15], [-0.5, 1.3]].map(([z, length]) =>
    growingBox(panel, [length, 0.06, 0.11], [x - 0.7 + length / 2, p - 0.04, z], m.ink, 0.03),
  );
  box(panel, [0.8, 0.1, 0.3], [x - 0.3, p - 0.05, -1.08], m.green, 0.05);

  return ({ px, py, play, hover }: Pose) => {
    root.rotation.set(py * 0.12, 0, px * 0.2);
    // prima si seleziona la riga, poi esce il pannello, poi si scrive il report
    selection.scale.x = Math.max(0.001, smooth(play * 3));
    const out = smooth(play * 2 - 0.6);
    panel.position.set((1 - out) * -0.95, (1 - out) * 0.72 - hover * 0.3, 0);
    report.forEach((line, i) => (line.scale.x = Math.max(0.001, smooth(play * 4 - 2.4 - i * 0.3))));
  };
}

export function buildScene(name: SceneName): BuiltScene {
  const scene = new Scene();
  const root = new Group();
  scene.add(root);
  const m = materials();
  const isBrace = name.startsWith("brace");
  const view = (
    isBrace ? new Vector3(0, 0, 1) : name === "drawer" ? new Vector3(-0.8, -1.35, 0.95) : name === "extension" ? new Vector3(-0.62, -1.35, 0.5) : new Vector3(-0.75, -1.25, 1.25)
  ).normalize();
  addLights(scene, view, isBrace ? new Vector3(0, 1, 0) : new Vector3(0, 0, 1), name.startsWith("step") ? 0.2 : 1.4);

  const apply =
    name === "brace-left"
      ? brace(root, m, 1)
      : name === "brace-right"
        ? brace(root, m, -1)
        : name === "drawer"
          ? drawer(root, m)
          : name === "extension"
            ? extension(root, m)
            : step(root, m, Number(name.slice(-1)) as 1 | 2 | 3);
  return { scene, view, apply };
}
