"use client";

import { useEffect, useRef, useState } from "react";
import Image, { type StaticImageData } from "next/image";
import type { SceneName } from "./scenes";
import type { SceneHandle } from "./engine";

interface Scene3DProps {
  name: SceneName;
  /** Render di Blender: si vede finché il 3D non è pronto, e resta se non può partire. */
  poster: StaticImageData;
  sizes?: string;
  className?: string;
  /** Passando sopra, l'animazione dell'oggetto riparte. */
  replayOnHover?: boolean;
}

/** Oggetto decorativo che segue il puntatore e reagisce a passaggio e clic. */
export default function Scene3D({ name, poster, sizes, className = "", replayOnHover = false }: Scene3DProps) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<SceneHandle | null>(null);
  const [live, setLive] = useState(false);
  const isBrace = name.startsWith("brace");

  useEffect(() => {
    const el = root.current;
    const target = canvas.current;
    if (!el || !target) return;
    const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saveData || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let gone = false;
    let started = false;
    let waiting = false; // posa iniziale pronta, parte quando l'oggetto è ben visibile

    const play = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1]; // il più recente: ne possono arrivare più insieme
        handle.current?.setVisible(entry.isIntersecting);
        if (waiting && entry.intersectionRatio >= 0.45) {
          waiting = false;
          handle.current?.replay();
        }
      },
      { threshold: [0, 0.45] },
    );

    const load = new IntersectionObserver(
      async (entries) => {
        if (started || !entries.some((e) => e.isIntersecting)) return;
        started = true;
        load.disconnect();
        try {
          const { mountScene } = await import("./engine");
          if (gone) return;
          handle.current = mountScene(target, name, poster.width / poster.height, () => setLive(false));
          // già sullo schermo: si continua dalla posa dell'immagine, senza salti
          if (!isBrace && el.getBoundingClientRect().top > innerHeight) {
            handle.current.rewind();
            waiting = true;
          }
          setLive(true);
          play.observe(el);
        } catch {
          // niente WebGL: resta l'immagine
        }
      },
      { rootMargin: "500px" },
    );
    load.observe(el);

    return () => {
      gone = true;
      load.disconnect();
      play.disconnect();
      handle.current?.destroy();
      handle.current = null;
    };
  }, [name, poster, isBrace]);

  return (
    <div
      ref={root}
      aria-hidden="true"
      className={`relative select-none ${className}`}
      onPointerEnter={(e) => {
        if (e.pointerType !== "mouse") return;
        handle.current?.setHover(true);
        if (replayOnHover) handle.current?.replay();
      }}
      onPointerLeave={() => handle.current?.setHover(false)}
      onClick={() => (replayOnHover ? handle.current?.replay() : handle.current?.press())}
    >
      <Image
        src={poster}
        alt=""
        sizes={sizes}
        unoptimized={!sizes}
        draggable={false}
        className={`h-auto w-full ${live ? "invisible" : ""}`}
      />
      {/* 140% come BLEED in engine.ts: spazio per i movimenti fuori dall'immagine */}
      <canvas
        ref={canvas}
        className={`pointer-events-none absolute -left-[20%] -top-[20%] h-[140%] w-[140%] max-w-none ${live ? "" : "invisible"}`}
      />
    </div>
  );
}
