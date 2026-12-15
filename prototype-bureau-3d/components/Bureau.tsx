"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import data from "@/scenes.json";
import { Screen, TextVersion, zoomScale } from "./Panels";

const { scenes, intro } = data;
const sceneById = (id: string) => scenes.find((s) => s.id === id)!;

// Le bureau est une machine à états.
// door      : on arrive dans le couloir, la porte s'ouvre (vidéo), la lumière du bureau envahit l'image.
// flash     : écran blanc, le temps de charger le reste du site.
// intro     : plan large, le scroll fait avancer la caméra jusqu'à la vue bureau (séquence d'images).
// idle      : vue bureau, les écrans sont cliquables.
// going     : vidéo aller vers un écran.
// open      : l'écran est allumé et affiche son contenu.
// closing   : l'écran s'éteint, puis retour au bureau ou passage direct vers `next`.
// switching : vidéo directe d'un écran à un autre, sans repasser par la vue bureau.
// returning : vidéo retour vers la vue bureau.
type Phase =
  | { k: "door" }
  | { k: "flash" }
  | { k: "intro" }
  | { k: "idle" }
  | { k: "going"; id: string }
  | { k: "open"; id: string; clip?: string } // clip : la vidéo d'arrivée finit de jouer sous le zoom
  | { k: "closing"; id: string; next?: string }
  | { k: "switching"; from: string; to: string }
  | { k: "returning"; id: string };

// Vidéos : <id> (bureau -> écran), <id>-retour, et <a>-<b> pour chaque passage direct entre deux écrans.
const clips = scenes.flatMap((s) => [
  s.id,
  `${s.id}-retour`,
  ...scenes.filter((o) => o.id !== s.id).map((o) => `${s.id}-${o.id}`),
]);
const videoSrc = (clip: string) => `/videos/${clip}.mp4`;
const introSrc = (i: number) => `/frames/entree/${String(i + 1).padStart(3, "0")}.jpg`;
const SCREEN_OFF_MS = 150; // le contenu s'efface, puis le dézoom et la vidéo retour partent ensemble
const ARRIVE_S = 0.42; // le zoom dans l'écran démarre pendant la fin du trajet, pour un seul mouvement
// Télé et tablette : à l'arrêt de la caméra, l'écran s'allume en blanc un court instant, puis on y entre.
const POWER_MS = 200;
const isDevice = (id: string) => sceneById(id).theme !== "board";
const FLASH_MIN_MS = 150; // le blanc de la porte tient juste assez pour qu'on le sente
const FLASH_MAX_MS = 1200; // au-delà on n'attend plus : les vidéos finissent de charger en fond
const ARRIVAL_MS = 900; // le bureau émerge du blanc

// La lumière du mur néon (rendue dans Blender) envahit la fin de la vidéo ; le blanc du site prend le relais.
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const whiteAt = (t: number) => {
  const x = clamp01((t - 0.82) / 0.18);
  return x * x * (3 - 2 * x);
};

function clipOf(p: Phase): string | null {
  if (p.k === "going") return p.id;
  if (p.k === "returning") return `${p.id}-retour`;
  if (p.k === "switching") return `${p.from}-${p.to}`;
  if (p.k === "open") return p.clip ?? null;
  return null;
}

function stillOf(p: Phase): string {
  if (p.k === "door") return "/frames/porte.debut.jpg";
  if (p.k === "intro" || p.k === "flash") return introSrc(0);
  if (p.k === "switching") return `/frames/${p.from}.fin.jpg`;
  if (p.k === "open" || p.k === "closing" || p.k === "returning") return `/frames/${p.id}.fin.jpg`;
  return "/frames/bureau.jpg";
}

export default function Bureau() {
  const [phase, setPhase] = useState<Phase>({ k: "door" });
  const loadedSet = useRef(new Set<string>());
  const door = useRef<HTMLVideoElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const [arriving, setArriving] = useState(false);
  const [powered, setPowered] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [hasAudio, setHasAudio] = useState(true);
  const [textMode, setTextMode] = useState(false);
  const videos = useRef<Record<string, HTMLVideoElement | null>>({});
  const audio = useRef<HTMLAudioElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const hint = useRef<HTMLDivElement>(null);
  const frames = useRef<HTMLImageElement[]>([]);
  const progress = useRef({ cur: 0, target: 0 });
  const reducedMotion = useRef(false);

  // Chaque image et vidéo prête fait avancer la barre de chargement du flash.
  const markLoaded = useCallback((key: string) => {
    if (loadedSet.current.has(key)) return;
    loadedSet.current.add(key);
  }, []);

  // Précharge la séquence d'entrée.
  useEffect(() => {
    reducedMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion.current) setPhase({ k: "flash" });
    frames.current = Array.from({ length: intro.frames }, (_, i) => {
      const img = new Image();
      img.onload = img.onerror = () => markLoaded(`f${i}`);
      img.src = introSrc(i);
      return img;
    });
  }, [markLoaded]);

  // La porte s'ouvre dès que sa vidéo peut être lue.
  useEffect(() => {
    if (phase.k !== "door") return;
    const v = door.current;
    if (!v) return;
    const play = () => v.play().catch(() => setPhase({ k: "flash" }));
    if (v.readyState >= 3) play();
    else v.addEventListener("canplaythrough", play, { once: true });
    // Le blanc suit la fin de la vidéo image par image.
    let raf = 0;
    const tick = () => {
      const t = v.duration ? v.currentTime / v.duration : 0;
      if (flash.current) flash.current.style.opacity = String(whiteAt(t));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      v.removeEventListener("canplaythrough", play);
      // Le blanc reprend la main : les classes CSS pilotent la suite.
      if (flash.current) flash.current.style.opacity = "";
    };
  }, [phase.k]);

  // Le flash blanc dure le temps du chargement, puis s'efface sur le plan large.
  useEffect(() => {
    if (phase.k !== "flash") return;
    const start = performance.now();
    const t = setInterval(() => {
      const elapsed = performance.now() - start;
      // Seules les images du scroll sont nécessaires tout de suite (chargées pendant l'ouverture de la porte).
      const framesReady = [...loadedSet.current].filter((k) => k.startsWith("f")).length >= intro.frames;
      if ((elapsed > FLASH_MIN_MS && framesReady) || elapsed > FLASH_MAX_MS) {
        clearInterval(t);
        progress.current = { cur: 0, target: 0 };
        setArriving(true);
        setPhase({ k: "intro" });
      }
    }, 40);
    return () => clearInterval(t);
  }, [phase.k]);

  useEffect(() => {
    if (!arriving) return;
    const t = setTimeout(() => setArriving(false), ARRIVAL_MS);
    return () => clearTimeout(t);
  }, [arriving]);

  // Entrée : la position du scroll choisit l'image affichée, avec un léger lissage.
  useEffect(() => {
    if (phase.k !== "intro") return;
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const p = progress.current;
    let raf = 0;
    let drawn = -1;
    const tick = () => {
      p.cur += (p.target - p.cur) * (reducedMotion.current ? 1 : 0.16);
      if (Math.abs(p.target - p.cur) < 0.0005) p.cur = p.target;
      const i = Math.round(p.cur * (intro.frames - 1));
      const img = frames.current[i];
      if (i !== drawn && img?.complete && img.naturalWidth) {
        ctx.drawImage(img, 0, 0, ctx.canvas.width, ctx.canvas.height);
        drawn = i;
      }
      if (hint.current) hint.current.style.opacity = String(Math.max(0, 1 - p.cur * 5));
      if (p.cur >= 1) return setPhase({ k: "idle" });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase.k]);

  const finish = useCallback((p: Phase) => {
    if (p.k === "going" || p.k === "switching") {
      const id = p.k === "going" ? p.id : p.to;
      if (!isDevice(id) || reducedMotion.current) return setPhase({ k: "open", id });
      setPowered(id);
      setTimeout(() => setPhase({ k: "open", id }), POWER_MS);
    }
    else if (p.k === "returning") setPhase({ k: "idle" });
  }, []);

  // Joue la vidéo de la phase en cours ; les autres reviennent à leur début, invisibles.
  useEffect(() => {
    const clip = clipOf(phase);
    for (const [name, v] of Object.entries(videos.current)) {
      if (v && name !== clip && v.currentTime > 0) {
        v.pause();
        v.currentTime = 0;
      }
    }
    if (!clip || phase.k === "open") return;
    const v = videos.current[clip];
    if (!v || reducedMotion.current) return finish(phase);
    v.currentTime = 0;
    v.play().catch(() => finish(phase));
    if (phase.k !== "going" && phase.k !== "switching") return;
    // Juste avant la fin du trajet, on entre dans l'écran pendant que la vidéo finit de jouer.
    const id = phase.k === "going" ? phase.id : phase.to;
    let raf = 0;
    if (isDevice(id)) return; // l'appareil s'allume à la fin de la vidéo (voir finish)
    const check = () => {
      const left = v.duration ? v.duration - v.currentTime : Infinity;
      if (left < ARRIVE_S) return setPhase({ k: "open", id, clip });
      raf = requestAnimationFrame(check);
    };
    raf = requestAnimationFrame(check);
    return () => cancelAnimationFrame(raf);
  }, [phase, finish]);

  useEffect(() => {
    if (phase.k === "closing" || phase.k === "idle") setPowered(null);
  }, [phase.k]);

  // L'écran s'éteint avant que la caméra reparte.
  useEffect(() => {
    if (phase.k !== "closing") return;
    const t = setTimeout(
      () =>
        setPhase(
          phase.next ? { k: "switching", from: phase.id, to: phase.next } : { k: "returning", id: phase.id },
        ),
      reducedMotion.current ? 0 : SCREEN_OFF_MS,
    );
    return () => clearTimeout(t);
  }, [phase]);

  const open = useCallback(
    (id: string) => {
      if (phase.k === "idle") setPhase({ k: "going", id });
      else if (phase.k === "open" && phase.id !== id) setPhase({ k: "closing", id: phase.id, next: id });
    },
    [phase],
  );

  const close = useCallback(() => {
    if (phase.k === "open") setPhase({ k: "closing", id: phase.id });
  }, [phase]);

  // Scroll, glisser au doigt et clavier.
  useEffect(() => {
    if (textMode) return;
    const p = progress.current;
    const nudge = (d: number) => {
      // Faire défiler pendant l'ouverture de la porte passe directement au flash.
      if (phase.k === "door" && d > 0) return setPhase({ k: "flash" });
      if (phase.k === "intro") p.target = Math.min(1, Math.max(0, p.target + d));
      else if (phase.k === "idle" && d < 0) {
        // Remonter depuis la vue bureau ramène vers le plan large.
        p.cur = 1;
        p.target = Math.max(0, 1 + d);
        setPhase({ k: "intro" });
      }
    };
    const onWheel = (e: WheelEvent) => nudge((e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY) / 1800);
    let touchY = 0;
    const onTouchStart = (e: TouchEvent) => (touchY = e.touches[0].clientY);
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0].clientY;
      nudge((touchY - y) / 900);
      touchY = y;
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.("input, textarea")) return;
      if (e.key === "Escape") return close();
      if (["ArrowDown", "PageDown", " "].includes(e.key)) nudge(0.2);
      if (["ArrowUp", "PageUp"].includes(e.key)) nudge(-0.2);
      if (phase.k === "open" && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
        const i = scenes.findIndex((s) => s.id === phase.id);
        const j = (i + (e.key === "ArrowRight" ? 1 : -1) + scenes.length) % scenes.length;
        open(scenes[j].id);
      }
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("keydown", onKey);
    };
  }, [phase, textMode, open, close]);

  // Le navigateur n'autorise le son qu'après un premier geste.
  useEffect(() => {
    const start = () => audio.current?.play().catch(() => setHasAudio(false));
    window.addEventListener("pointerdown", start, { once: true });
    window.addEventListener("keydown", start, { once: true });
    return () => {
      window.removeEventListener("pointerdown", start);
      window.removeEventListener("keydown", start);
    };
  }, []);

  const toggleMute = () => {
    if (!audio.current) return;
    audio.current.muted = !muted;
    setMuted(!muted);
  };

  const activeClip = clipOf(phase);
  // « Entrer dans l'appareil » : on agrandit la scène autour de l'écran jusqu'à ce qu'il remplisse tout.
  // Le point de zoom reste en place pendant la sortie, pour que le dézoom accompagne la vidéo retour.
  const zoomId =
    phase.k === "open" || phase.k === "closing" || phase.k === "returning"
      ? phase.id
      : phase.k === "switching"
        ? phase.from
        : null;
  const zoomRect = zoomId ? sceneById(zoomId).screen : null;
  const inside = phase.k === "open";
  const zoomStyle = zoomRect
    ? {
        transformOrigin: `${zoomRect.x + zoomRect.w / 2}% ${zoomRect.y + zoomRect.h / 2}%`,
        transform: inside
          ? `translate(-50%, -50%) scale(${zoomScale(zoomRect)})`
          : undefined,
      }
    : undefined;
  const lit = phase.k === "open" || phase.k === "closing" ? phase : null;
  // L'écran allumé en blanc reste visible jusqu'à ce que son contenu apparaisse.
  const target =
    phase.k === "going" ? phase.id : phase.k === "switching" ? phase.to : phase.k === "open" ? phase.id : null;
  const poweredRect = powered && powered === target ? sceneById(powered).screen : null;
  const cinema = phase.k === "door" || phase.k === "flash";
  const busy = phase.k === "going" || phase.k === "returning" || phase.k === "closing" || phase.k === "switching";
  const current =
    phase.k === "open" || phase.k === "going" ? phase.id : phase.k === "switching" ? phase.to : null;

  return (
    <main className="bureau">
      <div className={`stage ${inside ? "is-inside" : ""} ${arriving ? "is-arriving" : ""}`} style={zoomStyle}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="still" src={stillOf(phase)} alt="Le bureau" />
        {clips.map((clip) => (
          <video
            key={clip}
            ref={(el) => {
              videos.current[clip] = el;
            }}
            className={`clip ${activeClip === clip ? "is-active" : ""}`}
            src={videoSrc(clip)}
            preload="auto"
            muted
            playsInline
            onEnded={() => activeClip === clip && finish(phase)}
            onError={() => {
              markLoaded(clip);
              if (activeClip === clip) finish(phase);
            }}
            onCanPlayThrough={() => markLoaded(clip)}
          />
        ))}

        <video
          ref={door}
          className={`clip ${phase.k === "door" ? "is-active" : ""}`}
          src="/videos/porte.mp4"
          preload="auto"
          muted
          playsInline
          onEnded={() => setPhase({ k: "flash" })}
          onError={() => phase.k === "door" && setPhase({ k: "flash" })}
        />

        <canvas
          ref={canvas}
          className={`clip ${phase.k === "intro" ? "is-active" : ""}`}
          width={1280}
          height={720}
          aria-hidden
        />

        {phase.k === "idle" &&
          scenes.map((s) => (
            <button
              key={s.id}
              className="hotspot"
              style={{ left: `${s.x}%`, top: `${s.y}%` }}
              onClick={() => open(s.id)}
              aria-label={s.label}
            >
              <span>{s.label}</span>
            </button>
          ))}

        {poweredRect && (
          <div
            className="screen-power"
            style={{ left: `${poweredRect.x}%`, top: `${poweredRect.y}%`, width: `${poweredRect.w}%`, height: `${poweredRect.h}%` }}
            aria-hidden
          />
        )}
        {lit && <Screen scene={sceneById(lit.id)} off={lit.k === "closing"} onClose={close} />}
      </div>

      <div className="grain" aria-hidden />

      <div ref={flash} className={`flash ${phase.k === "flash" ? "is-on" : ""}`} aria-hidden />

      {phase.k === "intro" && (
        <div className="scroll-hint" ref={hint}>
          <span className="mouse" aria-hidden />
          Faites défiler pour entrer
        </div>
      )}

      <header className={`topbar ${cinema ? "is-hidden" : ""}`}>
        <span className="brand">Norya</span>
        <div className="topbar-actions">
          {hasAudio && <button onClick={toggleMute}>{muted ? "Activer le son" : "Couper le son"}</button>}
          <button onClick={() => setTextMode(true)}>Version texte</button>
        </div>
      </header>

      {!cinema && phase.k !== "intro" && (
        <nav className="menu">
          {scenes.map((s) => (
            <button
              key={s.id}
              onClick={() => open(s.id)}
              disabled={busy}
              aria-current={current === s.id}
            >
              {s.label}
            </button>
          ))}
          {phase.k === "open" && (
            <button className="menu-back" onClick={close}>
              Bureau
            </button>
          )}
        </nav>
      )}

      {textMode && <TextVersion onClose={() => setTextMode(false)} />}

      <audio ref={audio} src="/audio/ambiance.mp3" loop onError={() => setHasAudio(false)} />
    </main>
  );
}
