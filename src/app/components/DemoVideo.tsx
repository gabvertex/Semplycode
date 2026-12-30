"use client";

import React, { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

type DemoVideoName = "main" | "files" | "question" | "agent" | "quiz" | "extension" | "extension-dark";

/**
 * Registrazione dell'app, muta e in loop: parte quando si vede, si ferma quando esce.
 * Con "riduci movimento" resta l'immagine e parte solo dal pulsante.
 */
export default function DemoVideo({
  name,
  caption,
  className = "",
}: {
  name: DemoVideoName;
  /** Una frase: descrive il video anche a chi non lo vede. */
  caption: string;
  className?: string;
}) {
  const { language } = useLanguage();
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  // Scelta fatta con il pulsante: da lì in poi lo scorrimento non riavvia più il video.
  const stopped = useRef(false);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    stopped.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) video.pause();
        else if (!stopped.current) video.play().catch(() => {}); // autoplay negato: resta l'immagine
      },
      { threshold: 0.35 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, [language]);

  const toggle = () => {
    const video = ref.current;
    if (!video) return;
    stopped.current = !video.paused;
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  };

  const label =
    language === "en" ? (playing ? "Pause video" : "Play video") : playing ? "Metti in pausa il video" : "Avvia il video";
  const src = `/videos/${name}-${language}`;

  return (
    <figure className={className}>
      <div className="relative overflow-hidden rounded-xl border border-rule bg-raised shadow-[0_8px_24px_rgba(0,0,0,0.06)]">
        <video
          key={src}
          ref={ref}
          src={`${src}.mp4`}
          poster={`${src}.webp`}
          width={1280}
          height={800}
          muted
          loop
          playsInline
          preload="none"
          aria-label={caption}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          className="block h-auto w-full"
        />
        <button
          type="button"
          onClick={toggle}
          aria-label={label}
          className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-lg bg-black/60 text-white transition-colors hover:bg-black/80"
        >
          {playing ? <Pause size={15} strokeWidth={1.75} /> : <Play size={15} strokeWidth={1.75} />}
        </button>
      </div>
      <figcaption className="mt-3 text-sm text-muted">{caption}</figcaption>
    </figure>
  );
}
