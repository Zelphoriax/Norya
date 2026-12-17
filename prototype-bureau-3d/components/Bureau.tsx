"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import data from "@/scenes.json";
import { PlanStory, Screen, TextVersion, zoomScale } from "./Panels";

const { scenes, intro } = data;
const sceneById = (id: string) => scenes.find((s) => s.id === id)!;
// Passage direct entre deux écrans seulement si les deux en ont une vidéo ; sinon on repasse par la vue bureau.
const hasDirect = (a: string, b: string) => sceneById(a).direct !== false && sceneById(b).direct !== false;
// Le dossier se lit sans bouger la caméra : pas de vidéo, on reste sur la vue bureau.
const isStill = (id: string) => (sceneById(id) as { still?: boolean }).still === true;
const isDossier = (id: string) => sceneById(id).theme === "dossier";
const offAtLeave = (id: string) => (sceneById(id) as { ecranEteint?: boolean }).ecranEteint === true;
// Menu de droite, dans l'ordre de lecture de Norya : le film, qui nous sommes, nos réalisations, le blog, l'audit.
// Zone cliquable = taille de l'objet dans la vue bureau (en % de l'image), pour une surbrillance à sa mesure.
const zoneOf = (s: { zone?: { w: number; h: number } }) => (s.zone ? { width: `${s.zone.w}%`, height: `${s.zone.h}%` } : {});
const MENU: ({ id: string } | { lien: string; label: string })[] = [
  { id: "film" },
  { id: "norya" },
  { id: "projets" },
  { lien: "/blog", label: "Le blog" },
  { id: "contact" },
];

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
  | { k: "returning"; id: string; then?: string }; // then : écran suivant quand il n'y a pas de passage direct

// Vidéos : <id> (bureau -> écran), <id>-retour, et <a>-<b> pour chaque passage direct entre deux écrans.
const clips = scenes.filter((s) => !isStill(s.id)).flatMap((s) => [
  s.id,
  `${s.id}-retour`,
  ...scenes.filter((o) => o.id !== s.id && hasDirect(s.id, o.id)).map((o) => `${s.id}-${o.id}`),
]);
const videoSrc = (clip: string) => `/videos/${clip}.mp4`;
// En quittant la télé ou la tablette, les vidéos commencent après le blanc de l'écran (rendu dans Blender
// pour l'arrivée) : on repart d'un écran éteint, sans voile blanc. Part de la vidéo sautée :
const LEAVE_SKIP = { retour: 0.23, direct: 0.31 };
const leaveStart = (clip: string, v: HTMLVideoElement) => {
  const from = clip.split("-")[0];
  if (!clip.includes("-") || !offAtLeave(from) || !v.duration) return 0;
  return v.duration * (clip.endsWith("-retour") ? LEAVE_SKIP.retour : LEAVE_SKIP.direct);
};
// Toutes les images fixes, chargées dès l'arrivée et posées l'une sur l'autre : on passe de l'une à l'autre
// sans attendre de chargement (sinon l'ancienne image, un écran blanc, reste affichée pendant le départ).
const STILLS = [
  "/frames/porte.debut.jpg",
  "/frames/entree/001.jpg",
  "/frames/bureau.jpg",
  ...scenes.flatMap((s) => [`/frames/${s.id}.fin.jpg`, ...((s as { ecranEteint?: boolean }).ecranEteint ? [`/frames/${s.id}.off.jpg`] : [])]),
];
const introSrc = (i: number) => `/frames/entree/${String(i + 1).padStart(3, "0")}.jpg`;
const SCREEN_OFF_MS = 150; // le contenu s'efface, puis le dézoom et la vidéo retour partent ensemble
const ARRIVE_S = 0.42; // le zoom dans l'écran démarre pendant la fin du trajet, pour un seul mouvement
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
  // En repartant d'un écran qui s'allume en blanc, on montre l'écran éteint : pas de voile blanc au départ.
  if (p.k === "switching") return `/frames/${p.from}.${offAtLeave(p.from) ? "off" : "fin"}.jpg`;
  if ((p.k === "closing" || p.k === "returning") && offAtLeave(p.id)) return `/frames/${p.id}.off.jpg`;
  if ((p.k === "open" || p.k === "closing") && isStill(p.id)) return "/frames/bureau.jpg";
  if (p.k === "open" || p.k === "closing" || p.k === "returning") return `/frames/${p.id}.fin.jpg`;
  return "/frames/bureau.jpg";
}

export default function Bureau() {
  const [phase, setPhase] = useState<Phase>({ k: "door" });
  const loadedSet = useRef(new Set<string>());
  const door = useRef<HTMLVideoElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const [arriving, setArriving] = useState(false);
  const [muted, setMuted] = useState(false);
  const [hasAudio, setHasAudio] = useState(true);
  const [textMode, setTextMode] = useState(false);
  const [doorStarted, setDoorStarted] = useState(false);
  const videos = useRef<Record<string, HTMLVideoElement | null>>({});
  const audio = useRef<HTMLAudioElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const hint = useRef<HTMLDivElement>(null);
  const frames = useRef<HTMLImageElement[]>([]);
  const progress = useRef({ cur: 0, target: 0 });
  // Écran demandé depuis la vue large : on termine l'entrée puis on y va.
  const queued = useRef<string | null>(null);
  const glide = useRef(0);
  const reducedMotion = useRef(false);
  // Vidéo réellement en lecture : tant qu'elle ne l'est pas, l'image fixe reste visible (jamais d'écran blanc).
  const [playingClip, setPlayingClip] = useState<string | null>(null);
  // Remonter vers le plan large : seulement par un vrai geste, pas par l'élan de la molette après un retour.
  const idleSince = useRef(0);
  const upward = useRef({ sum: 0, at: 0 });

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

  // La porte reste fermée jusqu'au premier geste du visiteur, puis s'ouvre en accélérant.
  useEffect(() => {
    if (phase.k !== "door" || !doorStarted) return;
    const v = door.current;
    if (!v) return;
    const play = () => v.play().catch(() => setPhase({ k: "flash" }));
    if (v.readyState >= 3) play();
    else v.addEventListener("canplaythrough", play, { once: true });
    // Le blanc suit la fin de la vidéo image par image ; la vitesse monte au fil de l'ouverture.
    let raf = 0;
    const tick = () => {
      const t = v.duration ? v.currentTime / v.duration : 0;
      v.playbackRate = 0.85 + 1.25 * t * t;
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
  }, [phase.k, doorStarted]);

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
    let last = performance.now();
    const tick = (now: number) => {
      // Lissage indépendant de la cadence de l'écran.
      const dt = Math.min(64, now - last); last = now;
      const k = reducedMotion.current ? 1 : 1 - Math.pow(1 - (queued.current ? 0.2 : 0.14), dt / 16.7);
      p.cur += (p.target - p.cur) * k;
      if (Math.abs(p.target - p.cur) < 0.0005) p.cur = p.target;
      // Fondu entre deux images voisines : le mouvement reste continu entre les images rendues.
      const f = p.cur * (intro.frames - 1);
      const i = Math.floor(f), t = f - i;
      const a = frames.current[i], b = frames.current[Math.min(i + 1, intro.frames - 1)];
      const key = Math.round(f * 20);
      if (key !== drawn && a?.complete && a.naturalWidth) {
        ctx.globalAlpha = 1;
        ctx.drawImage(a, 0, 0, ctx.canvas.width, ctx.canvas.height);
        if (t > 0.02 && b?.complete && b.naturalWidth) {
          ctx.globalAlpha = t;
          ctx.drawImage(b, 0, 0, ctx.canvas.width, ctx.canvas.height);
          ctx.globalAlpha = 1;
        }
        drawn = key;
      }
      if (hint.current) hint.current.style.opacity = String(Math.max(0, 1 - p.cur * 5));
      if (p.cur >= 1) return setPhase({ k: "idle" });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase.k]);

  const finish = useCallback((p: Phase) => {
    // Télé et tablette passent au blanc dans la vidéo elle-même (rendu Blender), pendant que la caméra avance.
    if (p.k === "going") setPhase({ k: "open", id: p.id });
    else if (p.k === "switching") setPhase({ k: "open", id: p.to });
    else if (p.k === "returning")
      setPhase(p.then ? (isStill(p.then) ? { k: "open", id: p.then } : { k: "going", id: p.then }) : { k: "idle" });
  }, []);

  // Joue la vidéo de la phase en cours ; les autres reviennent à leur début, invisibles.
  useEffect(() => {
    const clip = clipOf(phase);
    for (const [name, v] of Object.entries(videos.current)) {
      if (v && name !== clip && Math.abs(v.currentTime - leaveStart(name, v)) > 0.01) {
        v.pause();
        v.currentTime = leaveStart(name, v);
      }
    }
    if (!clip || phase.k === "open") return;
    const v = videos.current[clip];
    if (!v || reducedMotion.current) return finish(phase);
    setPlayingClip(null); // l'image fixe reste affichée jusqu'à ce que la vidéo joue vraiment
    let cancelled = false;
    // On attend de connaître la durée pour partir au bon endroit (sinon la vidéo de départ commence sur le blanc).
    const start = () => {
      if (cancelled) return;
      v.currentTime = leaveStart(clip, v);
      v.play().catch((e: DOMException) => {
        // Une lecture interrompue par la suivante n'est pas une erreur : on ne saute pas d'étape.
        if (!cancelled && e?.name !== "AbortError") finish(phase);
      });
    };
    if (v.readyState >= 1) start();
    else v.addEventListener("loadedmetadata", start, { once: true });
    // Filet de sécurité : une vidéo pas encore chargée ne fait jamais attendre, on arrive directement.
    const stuck = window.setTimeout(() => {
      if (!cancelled && (v.paused || v.currentTime < leaveStart(clip, v) + 0.05)) finish(phase);
    }, 1500);
    const cleanup = () => {
      cancelled = true;
      clearTimeout(stuck);
      v.removeEventListener("loadedmetadata", start);
    };
    if (phase.k !== "going" && phase.k !== "switching") return cleanup;
    // Juste avant la fin du trajet, on entre dans l'écran pendant que la vidéo finit de jouer.
    const id = phase.k === "going" ? phase.id : phase.to;
    let raf = 0;
    const check = () => {
      const left = v.duration ? v.duration - v.currentTime : Infinity;
      if (left < ARRIVE_S) return setPhase({ k: "open", id, clip });
      raf = requestAnimationFrame(check);
    };
    raf = requestAnimationFrame(check);
    return () => {
      cancelAnimationFrame(raf);
      cleanup();
    };
  }, [phase, finish]);

  // L'écran s'éteint avant que la caméra reparte.
  useEffect(() => {
    if (phase.k !== "closing") return;
    const t = setTimeout(
      () =>
        setPhase(
          isStill(phase.id)
            ? phase.next
              ? { k: "going", id: phase.next }
              : { k: "idle" }
            : phase.next && hasDirect(phase.id, phase.next)
              ? { k: "switching", from: phase.id, to: phase.next }
              : { k: "returning", id: phase.id, then: phase.next },
        ),
      reducedMotion.current ? 0 : SCREEN_OFF_MS,
    );
    return () => clearTimeout(t);
  }, [phase]);

  const open = useCallback(
    (id: string) => {
      if (phase.k === "idle") setPhase(isStill(id) ? { k: "open", id } : { k: "going", id });
      else if (phase.k === "open" && phase.id !== id) setPhase({ k: "closing", id: phase.id, next: id });
    },
    [phase],
  );

  // Depuis la vue large, un bouton du menu ouvre directement l'écran choisi, dans un fondu clair,
  // sans faire avancer la caméra jusqu'au bureau (ça n'aurait pas de sens pour la télé ou le tableau).
  const openDirect = useCallback((id: string) => {
    queued.current = null;
    setDoorStarted(true);
    progress.current.cur = progress.current.target = 1;
    setArriving(true);
    setPhase({ k: "open", id });
  }, []);
  // Depuis la vue large, un bouton du menu fait glisser la caméra jusqu'au bureau, puis joue le trajet vers l'écran.
  const openFromWide = useCallback((id: string) => {
    queued.current = id;
    progress.current.target = 1;
  }, []);
  useEffect(() => {
    if (phase.k !== "idle" || !queued.current) return;
    const id = queued.current;
    queued.current = null;
    open(id);
  }, [phase, open]);

  // Arrivée depuis le blog avec une ancre (/#contact, /#faq…) : on ouvre la version texte à cette partie.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id) return;
    if (id.startsWith("ecran-") && scenes.some((s) => s.id === id.slice(6))) {
      window.history.replaceState(null, "", window.location.pathname);
      openDirect(id.slice(6));
      return;
    }
    setTextMode(true);
    const t = setTimeout(() => document.getElementById(id)?.scrollIntoView(), 350);
    return () => clearTimeout(t);
  }, [openDirect]);

  // « Revenir au bureau » depuis la version texte : on retrouve toujours la vue bureau.
  const leaveText = useCallback(() => {
    setTextMode(false);
    if (phase.k === "door" || phase.k === "flash" || phase.k === "intro") {
      setDoorStarted(true);
      progress.current.cur = progress.current.target = 1;
      setPhase({ k: "idle" });
    } else if (phase.k === "open") setPhase({ k: "closing", id: phase.id });
  }, [phase]);

  const close = useCallback(() => {
    if (phase.k === "open") setPhase({ k: "closing", id: phase.id });
  }, [phase]);

  useEffect(() => {
    if (phase.k === "idle") idleSince.current = performance.now();
  }, [phase.k]);

  // Scroll, glisser au doigt et clavier.
  useEffect(() => {
    if (textMode) return;
    const p = progress.current;
    const nudge = (d: number) => {
      // Devant la porte, le premier geste l'ouvre.
      if (phase.k === "door") return d > 0 && setDoorStarted(true);
      if (phase.k === "intro") {
        p.target = Math.min(1, Math.max(0, p.target + d));
        // Dès qu'on a vraiment commencé à avancer, la caméra termine le trajet d'elle-même.
        clearTimeout(glide.current);
        if (d > 0 && p.target > 0.06) glide.current = window.setTimeout(() => (p.target = 1), 120);
      }
      else if (phase.k === "idle" && d < 0) {
        // Remonter depuis la vue bureau ramène vers le plan large, mais seulement par un geste franc
        // et pas dans la seconde qui suit le retour au bureau (l'élan de la molette ou du doigt continue).
        const now = performance.now();
        if (now - idleSince.current < 1200) return;
        const u = upward.current;
        if (now - u.at > 300) u.sum = 0;
        u.sum += -d;
        u.at = now;
        if (u.sum < 0.25) return;
        u.sum = 0;
        p.cur = 1;
        p.target = 0.75;
        setPhase({ k: "intro" });
      }
    };
    // Un défilement dans un écran, le menu ou un formulaire ne déplace jamais la caméra.
    const inUi = (e: Event) => !!(e.target as HTMLElement)?.closest?.(".screen, .plan-story, nav, header, .textmode");
    const onWheel = (e: WheelEvent) => {
      if (inUi(e)) return;
      nudge((e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY) / 900);
    };
    let touchY = 0;
    const onTouchStart = (e: TouchEvent) => (touchY = e.touches[0].clientY);
    const onTouchMove = (e: TouchEvent) => {
      if (inUi(e)) return;
      const y = e.touches[0].clientY;
      nudge((touchY - y) / 450);
      touchY = y;
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.("input, textarea, select, [contenteditable]")) return;
      if (e.key === "Escape") return close();
      if (phase.k === "door" && ["Enter", "ArrowRight"].includes(e.key)) return setDoorStarted(true);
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
  const zoomRaw =
    phase.k === "open" || phase.k === "closing" || phase.k === "returning"
      ? phase.id
      : phase.k === "switching"
        ? phase.from
        : null;
  const zoomId = zoomRaw && !isStill(zoomRaw) ? zoomRaw : null;
  const zoomRect = zoomId ? sceneById(zoomId).screen : null;
  const inside = phase.k === "open" && !isStill(phase.id) && !isDossier(phase.id);
  const zoomStyle = zoomRect
    ? {
        transformOrigin: `${zoomRect.x + zoomRect.w / 2}% ${zoomRect.y + zoomRect.h / 2}%`,
        transform: inside
          ? `translate(-50%, -50%) scale(${zoomScale(zoomRect)})`
          : undefined,
      }
    : undefined;
  const lit = phase.k === "open" || phase.k === "closing" ? phase : null;
  const cinema = phase.k === "door" || phase.k === "flash";
  const busy = phase.k === "going" || phase.k === "returning" || phase.k === "closing" || phase.k === "switching";
  const current =
    phase.k === "open" || phase.k === "going" ? phase.id : phase.k === "switching" ? phase.to : null;

  return (
    <main className="bureau" data-phase={phase.k}>
      <div className={`stage ${inside ? "is-inside" : ""} ${arriving ? "is-arriving" : ""}`} style={zoomStyle}>
        {STILLS.map((src) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={src}
            className={`still ${stillOf(phase) === src ? "is-on" : ""}`}
            src={src}
            alt={stillOf(phase) === src ? "Le bureau" : ""}
            decoding="sync"
            fetchPriority={src.includes("porte") ? "high" : "auto"}
          />
        ))}
        {clips.map((clip) => (
          <video
            key={clip}
            ref={(el) => {
              videos.current[clip] = el;
            }}
            className={`clip ${activeClip === clip && playingClip === clip ? "is-active" : ""}`}
            // Les trajets se chargent une fois la porte ouverte : elle passe en premier, même sur une connexion lente.
            src={phase.k === "door" ? undefined : videoSrc(clip)}
            preload="auto"
            muted
            playsInline
            onPlaying={() => setPlayingClip(clip)}
            onEnded={() => activeClip === clip && finish(phase)}
            onError={() => {
              markLoaded(clip);
              if (activeClip === clip) finish(phase);
            }}
            onCanPlayThrough={() => markLoaded(clip)}
            onLoadedMetadata={(e) => {
              if (activeClip !== clip) e.currentTarget.currentTime = leaveStart(clip, e.currentTarget);
            }}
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
          scenes.filter((s) => !(s as { horsChamp?: boolean }).horsChamp).map((s) => (
            <button
              key={s.id}
              className="hotspot"
              style={{ left: `${s.x}%`, top: `${s.y}%`, ...zoneOf(s) }}
              onClick={() => open(s.id)}
              aria-label={s.label}
            />
          ))}

        {lit &&
          (isStill(lit.id) || isDossier(lit.id) ? (
            <PlanStory key={lit.id} scene={sceneById(lit.id)} off={lit.k === "closing"} onDone={close} />
          ) : (
            <Screen scene={sceneById(lit.id)} off={lit.k === "closing"} onClose={close} />
          ))}
      </div>

      <div ref={flash} className={`flash ${phase.k === "flash" ? "is-on" : ""}`} aria-hidden />

      {phase.k === "door" && !doorStarted && (
        <button className="door-enter" onClick={() => setDoorStarted(true)}>
          <span className="mouse" aria-hidden />
          Entrer
        </button>
      )}

      {phase.k === "intro" && (
        <div className="scroll-hint" ref={hint}>
          <span className="mouse" aria-hidden />
          Faites défiler pour entrer
        </div>
      )}

      {(phase.k === "intro" || phase.k === "idle") && (
        <p className="accroche">
          Quand un client vous cherche avant d&apos;appeler,
          <br />
          il doit avoir envie de vous choisir.
        </p>
      )}

      <header className={`topbar ${cinema ? "is-hidden" : ""}`}>
        <span className="brand">Norya</span>
        <div className="topbar-actions">
          {hasAudio && <button onClick={toggleMute}>{muted ? "Activer le son" : "Couper le son"}</button>}
          {!(phase.k === "open" && phase.id === "projets") && <button onClick={() => setTextMode(true)}>Version texte</button>}
        </div>
      </header>

      {!cinema && (
        <nav
          className={`menu ${phase.k === "open" ? "menu--bas" : ""} ${phase.k === "open" && sceneById(phase.id).theme === "board" ? "menu--fonce" : ""}`}
          aria-label="Menu"
        >
          {MENU.map((m) =>
            "lien" in m ? (
              <a key={m.lien} href={m.lien}>
                {m.label}
              </a>
            ) : (
              <button
                key={m.id}
                onClick={() => (phase.k === "intro" ? openFromWide(m.id) : open(m.id))}
                disabled={busy}
                aria-current={current === m.id}
              >
                {sceneById(m.id).label}
              </button>
            ),
          )}
          {phase.k === "open" && (
            <button className="menu-back" onClick={close}>
              Bureau
            </button>
          )}
        </nav>
      )}

      <TextVersion open={textMode} onClose={leaveText} />

      <audio ref={audio} src="/audio/ambiance.mp3" loop onError={() => setHasAudio(false)} />
      {/* Grain de film sur le bureau seulement : il s'efface quand on est dans un écran (télé, tableau, tablette). */}
      <div className={`grain ${inside ? "is-hidden" : ""}`} aria-hidden />
    </main>
  );
}
