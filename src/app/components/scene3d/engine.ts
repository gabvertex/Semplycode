/**
 * Un solo renderer WebGL per tutti gli oggetti della pagina: disegna fuori
 * schermo e copia nel canvas 2D di ognuno. Lavora solo mentre qualcosa si muove.
 */
import { Mesh, OrthographicCamera, Vector3, WebGLRenderer } from "three";
import { buildScene, type Pose, type SceneName } from "./scenes";

/** Quanto il canvas è più grande dell'immagine, per lasciare spazio ai movimenti. */
export const BLEED = 1.4;

type Axis = keyof Pose;
const AXES: Axis[] = ["px", "py", "play", "hover"];
const STIFFNESS: Record<Axis, number> = { px: 70, py: 70, play: 38, hover: 110 };

interface View {
  canvas: HTMLCanvasElement;
  camera: OrthographicCamera;
  render: () => void;
  apply: (pose: Pose) => void;
  now: Pose;
  speed: Pose;
  goal: Pose;
  visible: boolean;
  onLost: () => void;
}

export interface SceneHandle {
  setVisible: (visible: boolean) => void;
  setHover: (hover: boolean) => void;
  /** Riporta l'animazione dell'oggetto all'inizio e la fa ripartire. */
  replay: () => void;
  /** Prepara la posa iniziale, senza farla partire. */
  rewind: () => void;
  press: () => void;
  destroy: () => void;
}

const views = new Set<View>();
let renderer: WebGLRenderer | null = null;
let frame = 0;
let last = 0;
const pointer = { x: 0, y: 0, active: false };

function getRenderer() {
  if (renderer) return renderer;
  renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.shadowMap.enabled = true;
  renderer.setScissorTest(true);
  renderer.domElement.addEventListener("webglcontextlost", () => {
    cancelAnimationFrame(frame);
    frame = 0;
    for (const v of [...views]) v.onLost();
    renderer = null;
  });
  return renderer;
}

function wake() {
  if (frame || !views.size) return;
  last = performance.now();
  frame = requestAnimationFrame(tick);
}

function aim(v: View) {
  const r = v.canvas.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const clamp = (n: number) => Math.min(1, Math.max(-1, n));
  if (pointer.active) {
    v.goal.px = clamp((pointer.x - cx) / (innerWidth * 0.5));
    v.goal.py = clamp((pointer.y - cy) / (innerHeight * 0.5));
  } else {
    // senza mouse gli oggetti seguono lo scorrimento
    const t = clamp((cy - innerHeight / 2) / (innerHeight / 2));
    v.goal.px = t * 0.5;
    v.goal.py = t * -0.6;
  }
}

function tick(time: number) {
  frame = 0;
  // passo fisso a 120 Hz: le molle restano stabili anche se la pagina rallenta
  const steps = Math.min(8, Math.max(1, Math.round((time - last) / (1000 / 120))));
  last = time;
  let moving = false;
  for (const v of views) {
    if (!v.visible) continue;
    let active = false;
    for (const a of AXES) {
      const k = STIFFNESS[a];
      const damping = 2 * Math.sqrt(k) * (a === "play" ? 0.8 : 0.72);
      for (let i = 0; i < steps; i++) {
        v.speed[a] += ((v.goal[a] - v.now[a]) * k - v.speed[a] * damping) / 120;
        v.now[a] += v.speed[a] / 120;
      }
      if (Math.abs(v.goal[a] - v.now[a]) > 0.0008 || Math.abs(v.speed[a]) > 0.002) active = true;
    }
    if (active) {
      moving = true;
      v.render();
    }
  }
  if (moving) frame = requestAnimationFrame(tick);
}

function onPointer(e: PointerEvent) {
  if (e.pointerType !== "mouse") return;
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.active = true;
  aimAll();
}
function aimAll() {
  for (const v of views) if (v.visible) aim(v);
  wake();
}

/** Inquadra la posa dell'immagine con lo stesso margine del 2% usato in Blender. */
function frameLikePoster(built: ReturnType<typeof buildScene>, isBrace: boolean, aspect: number) {
  const camera = new OrthographicCamera();
  camera.up.set(0, isBrace ? 1 : 0, isBrace ? 0 : 1);
  camera.position.copy(built.view).multiplyScalar(30);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  built.scene.updateMatrixWorld(true);
  const p = new Vector3();
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  built.scene.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const pos = o.geometry.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      y0 = Math.min(y0, p.y);
      y1 = Math.max(y1, p.y);
    }
  });
  const halfW = ((x1 - x0) * 1.04 * BLEED) / 2;
  const halfH = halfW / aspect;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  Object.assign(camera, { left: cx - halfW, right: cx + halfW, top: cy + halfH, bottom: cy - halfH, near: 0.1, far: 60 });
  camera.updateProjectionMatrix();
  return camera;
}

export function mountScene(
  canvas: HTMLCanvasElement,
  name: SceneName,
  aspect: number,
  onLost: () => void,
): SceneHandle {
  getRenderer(); // lancia subito se WebGL non c'è: resta l'immagine
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2D non disponibile");
  const isBrace = name.startsWith("brace");
  const built = buildScene(name);
  const rest: Pose = { px: 0, py: 0, play: 1, hover: 0 };
  // Nelle immagini i tre passi condividono l'inquadratura del secondo, il più alto.
  const framed = name.startsWith("step") ? buildScene("step-2") : built;
  framed.apply(rest);
  const camera = frameLikePoster(framed, isBrace, aspect);
  if (framed !== built) disposeScene(framed);

  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (!w || !h) return;
    canvas.width = w;
    canvas.height = h;
    view.render();
  };

  const view: View = {
    canvas,
    camera,
    apply: built.apply,
    now: { ...rest },
    speed: { px: 0, py: 0, play: 0, hover: 0 },
    goal: { ...rest },
    visible: false,
    onLost,
    render: () => {
      const gl = getRenderer();
      const { width: w, height: h } = canvas;
      const el = gl.domElement;
      if (el.width < w || el.height < h) gl.setSize(Math.max(el.width, w), Math.max(el.height, h), false);
      built.apply(view.now);
      gl.setViewport(0, 0, w, h);
      gl.setScissor(0, 0, w, h);
      gl.render(built.scene, camera);
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(el, 0, el.height - h, w, h, 0, 0, w, h);
    },
  };

  if (!views.size) {
    addEventListener("pointermove", onPointer, { passive: true });
    addEventListener("scroll", aimAll, { passive: true });
  }
  views.add(view);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  return {
    setVisible(visible) {
      view.visible = visible;
      if (visible) {
        aim(view);
        wake();
      }
    },
    setHover(hover) {
      view.goal.hover = hover ? 1 : 0;
      wake();
    },
    rewind() {
      view.now.play = view.goal.play = 0;
      view.speed.play = 0;
      view.render();
    },
    replay() {
      view.now.play = 0;
      view.speed.play = 0;
      view.goal.play = 1;
      wake();
    },
    press() {
      if (isBrace) view.goal.play += 1;
      else view.goal.play = view.goal.play > 0.5 ? 0 : 1;
      wake();
    },
    destroy() {
      observer.disconnect();
      views.delete(view);
      disposeScene(built);
      if (!views.size) {
        removeEventListener("pointermove", onPointer);
        removeEventListener("scroll", aimAll);
        cancelAnimationFrame(frame);
        frame = 0;
      }
    },
  };
}

function disposeScene({ scene }: ReturnType<typeof buildScene>) {
  scene.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      o.material.dispose();
    } else if ("shadow" in o) {
      (o as unknown as { dispose: () => void }).dispose();
    }
  });
}
