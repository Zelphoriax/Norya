"use client";

import { useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { ATLAS, BBD_ASSETS, CRACKS, DESKTOP, playCrack, spriteStyle } from "./broken-by-design";

// En trois temps, avec les vrais éclats de verre de « broken by design » (components/ui/broken-by-design.tsx) :
// 1. la carte cliquée vient au centre et grossit, le reste s'efface ;
// 2. les fissures du verre se propagent depuis le point d'impact (avec un petit claquement) ;
// 3. la carte éclate : chaque éclat, découpé dans la carte avec la forme réelle d'un morceau de verre,
//    part vers l'écran en tournant, pendant que la vue plonge en accélérant jusqu'au blanc.
// Une seconde de pause sur le blanc, puis onDone (on change alors de page).

export interface ShatterCard {
  src: string;
  title?: string;
  caption?: string;
}
type Box = { x: number; y: number; w: number; h: number };

const FOCUS_MS = 650; // la carte rejoint le centre et grossit
const CRACK_MS = 750; // les fissures se propagent depuis le point d'impact
const HOLD_MS = 350; // la carte fissurée tient, juste avant de céder
const BURST_MS = 700; // les éclats partent, la vue plonge
const PAUSE_MS = 1000; // pause sur le blanc avant la page
const FLASH_COLOR = "#f7f4ef"; // le fond des pages de réalisation

const SET = "desktop" as const;
const ATLAS_URL = `${BBD_ASSETS}/${ATLAS[SET].url}`;
const CRACK = CRACKS[SET];
// Les éclats couvrent cette zone du panneau d'origine : on l'étire pour qu'elle couvre exactement la carte.
const MIN_X = Math.min(...DESKTOP.map((p) => p.x));
const MAX_X = Math.max(...DESKTOP.map((p) => p.x + p.w));
const MIN_Y = Math.min(...DESKTOP.map((p) => p.y));
const MAX_Y = Math.max(...DESKTOP.map((p) => p.y + p.h));
const SPAN_X = MAX_X - MIN_X;
const SPAN_Y = MAX_Y - MIN_Y;

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

const pointsOf = (d: string) =>
  [...d.matchAll(/[ML]\s*([\d.]+)\s+([\d.]+)/g)].map((m) => [(+m[1] / CRACK.w) * 100, (+m[2] / CRACK.h) * 100] as const);

// Inverse une polyligne « M x y L x y … » pour qu'elle se trace depuis l'autre bout.
function reversePath(d: string) {
  const pts = [...d.matchAll(/[ML]\s*([\d.]+)\s+([\d.]+)/g)].map((m) => `${m[1]} ${m[2]}`);
  return "M" + pts.reverse().join("L");
}

// Le recto de la carte, identique à celle du ruban : la capture en haut, le nom et la ligne d'infos dessous.
function Face({ card, h }: { card: ShatterCard; h: number }) {
  const band = h * 0.24;
  return (
    <div style={{ position: "absolute", inset: 0, background: "#fff", display: "flex", flexDirection: "column" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={card.src} alt="" draggable={false} style={{ width: "100%", height: "76%", objectFit: "cover", objectPosition: "top", display: "block" }} />
      <div style={{ position: "relative", flex: 1, padding: `0 ${h * 0.0575}px`, color: "#1f1d1a" }}>
        <div style={{ position: "absolute", top: band * 0.48 - band * 0.27, fontFamily: "Georgia, serif", fontSize: band * 0.32, whiteSpace: "nowrap" }}>
          {card.title}
        </div>
        <div style={{ position: "absolute", top: band * 0.78 - band * 0.14, fontFamily: "system-ui, sans-serif", fontSize: band * 0.16, color: "#6b665d", whiteSpace: "nowrap" }}>
          {card.caption}
        </div>
      </div>
    </div>
  );
}

export default function GlassShatter({
  card,
  box,
  origin,
  sound = true,
  onDone,
}: {
  card: ShatterCard;
  box: Box;
  /** Point d'impact, en % de la carte (là où on a cliqué). */
  origin: { x: number; y: number };
  /** Claquements de verre synthétisés. */
  sound?: boolean;
  onDone: () => void;
}) {
  const move = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const whole = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  done.current = onDone;

  // Point d'impact dans le repère du panneau de verre (en %).
  const impact = useMemo(() => ({ x: MIN_X + (origin.x / 100) * SPAN_X, y: MIN_Y + (origin.y / 100) * SPAN_Y }), [origin.x, origin.y]);
  // Chaque fissure part de son bout le plus proche de l'impact ; les plus proches apparaissent d'abord.
  const cracks = useMemo(() => {
    const prep = (d: string, fine: boolean) => {
      const pts = pointsOf(d);
      const dist = ([x, y]: readonly [number, number]) => Math.hypot(x - impact.x, (y - impact.y) * 0.6);
      const near = Math.min(...pts.map(dist));
      const flip = dist(pts[pts.length - 1]) < dist(pts[0]);
      return { d: flip ? reversePath(d) : d, near, fine };
    };
    return [...CRACK.main.map((d) => prep(d, false)), ...CRACK.fine.map((d) => prep(d, true))];
  }, [impact.x, impact.y]);
  const flights = useMemo(() => {
    const r = rng(29);
    return DESKTOP.map(() => ({ spin: (r() - 0.5) * 70, rx: (r() - 0.5) * 120, ry: (r() - 0.5) * 120, far: 0.7 + r() * 0.8, tz: 200 + r() * 500 }));
  }, []);

  useEffect(() => {
    const el = wrap.current;
    const mover = move.current;
    if (!el || !mover) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      done.current();
      return;
    }
    // le verre doit être chargé avant la casse : on le demande dès le clic
    const pre = new Image();
    pre.src = ATLAS_URL;

    let audio: AudioContext | null = null;
    const crack = (gain: number, length: number) => {
      if (!sound) return;
      try {
        audio ??= new AudioContext();
        if (audio.state === "suspended") audio.resume().catch(() => {});
        playCrack(audio, gain, length);
      } catch {
        /* décoratif */
      }
    };

    const timers: number[] = [];
    const at = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));
    const shards = Array.from(el.querySelectorAll<HTMLElement>("[data-shard]"));
    const lines = Array.from(el.querySelectorAll<SVGPathElement>("[data-crack]"));
    const maxNear = Math.max(1, ...cracks.map((c) => c.near));

    // 1. La carte rejoint le centre de l'écran et grossit ; tout le reste s'efface derrière elle.
    veil.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FOCUS_MS, easing: "ease-out", fill: "forwards" });
    const vw = window.innerWidth, vh = window.innerHeight;
    const k = Math.min((vw * 0.56) / box.w, (vh * 0.7) / box.h);
    const tx = vw / 2 - (box.x + box.w / 2);
    const ty = vh / 2 - (box.y + box.h / 2);
    mover.animate([{ transform: "translate(0,0) scale(1)" }, { transform: `translate(${tx}px, ${ty}px) scale(${k})` }], {
      duration: FOCUS_MS,
      easing: "cubic-bezier(.65,0,.25,1)",
      fill: "forwards",
    });

    // 2. Les fissures du verre se propagent depuis l'impact ; un claquement, puis de petits craquements.
    at(FOCUS_MS, () => {
      crack(0.28, 0.12);
      el.animate(
        [{ transform: "translate(0,0)" }, { transform: "translate(-2px,1px)" }, { transform: "translate(2px,-1px)" }, { transform: "translate(0,0)" }],
        { duration: 160, easing: "linear" },
      );
      lines.forEach((ln) => {
        const c = cracks[Number(ln.dataset.crack)];
        ln.animate([{ strokeDashoffset: 1, opacity: 1 }, { strokeDashoffset: 0, opacity: 1 }], {
          duration: c.fine ? 160 : 260,
          delay: (c.near / maxNear) * (CRACK_MS - 260),
          easing: "cubic-bezier(.3,.7,.4,1)",
          fill: "forwards",
        });
      });
    });
    at(FOCUS_MS + CRACK_MS * 0.4, () => crack(0.12, 0.06));
    at(FOCUS_MS + CRACK_MS * 0.75, () => crack(0.1, 0.05));

    // 3. La casse : chaque éclat part vers l'écran en tournant, la vue plonge en accélérant, tout blanchit.
    at(FOCUS_MS + CRACK_MS + HOLD_MS, () => {
      crack(0.45, 0.35);
      at(90, () => crack(0.25, 0.2));
      at(200, () => crack(0.15, 0.15));
      el.querySelector("svg")?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" });
      if (whole.current) whole.current.style.visibility = "hidden";
      shards.forEach((s, n) => {
        s.style.visibility = "visible";
        const p = DESKTOP[n];
        const f = flights[n];
        const vx = p.cx - impact.x || 1;
        const vy = p.cy - impact.y || 1;
        const len = Math.hypot(vx, vy);
        const dist = Math.max(box.w, box.h) * f.far;
        s.animate(
          [
            { transform: "translate3d(0,0,0) rotate(0deg)", opacity: 1, filter: "brightness(1)" },
            {
              transform: `translate3d(${(vx / len) * dist * 0.15}px, ${(vy / len) * dist * 0.15}px, ${f.tz * 0.2}px) rotate(${f.spin * 0.1}deg)`,
              opacity: 1,
              filter: "brightness(1.25)",
              offset: 0.18,
            },
            {
              transform: `translate3d(${(vx / len) * dist}px, ${(vy / len) * dist}px, ${f.tz}px) rotate(${f.spin}deg) rotateX(${f.rx}deg) rotateY(${f.ry}deg)`,
              opacity: 0,
              filter: "brightness(1.4)",
            },
          ],
          { duration: BURST_MS, easing: "cubic-bezier(.5,0,.9,.5)", fill: "forwards" },
        );
      });
      // zoom « ultra accéléré » : lent au départ puis tout à coup très rapide
      el.animate([{ transform: "scale(1)" }, { transform: "scale(7)" }], {
        duration: BURST_MS,
        easing: "cubic-bezier(.8,0,1,.6)",
        fill: "forwards",
      });
      flash.current?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }], {
        duration: BURST_MS,
        easing: "ease-in",
        fill: "forwards",
      });
    });

    // 4. Une seconde de pause sur le blanc, puis la page.
    at(FOCUS_MS + CRACK_MS + HOLD_MS + BURST_MS + PAUSE_MS, () => done.current());
    return () => {
      timers.forEach(clearTimeout);
      audio?.close().catch(() => {});
    };
  }, [cracks, flights, impact.x, impact.y, box.x, box.y, box.w, box.h, sound]);

  const radius = box.w * 0.04;
  // Le panneau de verre est étiré pour que ses éclats recouvrent exactement la carte.
  const frame: React.CSSProperties = {
    position: "absolute",
    left: `${(-MIN_X / SPAN_X) * 100}%`,
    top: `${(-MIN_Y / SPAN_Y) * 100}%`,
    width: `${(100 / SPAN_X) * 100}%`,
    height: `${(100 / SPAN_Y) * 100}%`,
    transformStyle: "preserve-3d",
  };

  return createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: 100, pointerEvents: "all", perspective: 1100 }} aria-hidden>
      <div ref={veil} style={{ position: "absolute", inset: 0, background: "#fff", opacity: 0 }} />
      <div
        ref={move}
        style={{ position: "absolute", left: box.x, top: box.y, width: box.w, height: box.h, transformOrigin: "50% 50%", transformStyle: "preserve-3d" }}
      >
        <div ref={wrap} style={{ position: "absolute", inset: 0, transformOrigin: `${origin.x}% ${origin.y}%`, transformStyle: "preserve-3d" }}>
          {/* la carte entière, tant qu'elle n'a pas cédé */}
          <div ref={whole} style={{ position: "absolute", inset: 0, borderRadius: radius, overflow: "hidden", boxShadow: "0 30px 80px rgba(0,0,0,.18)" }}>
            <Face card={card} h={box.h} />
          </div>

          <div style={frame}>
            {/* les éclats : la carte découpée avec la forme réelle de chaque morceau de verre */}
            {DESKTOP.map((p) => {
              const sprite = spriteStyle(SET, p.id);
              return (
                <div
                  key={p.id}
                  data-shard
                  style={{
                    position: "absolute", left: `${p.x}%`, top: `${p.y}%`, width: `${p.w}%`, height: `${p.h}%`,
                    visibility: "hidden", transformOrigin: "50% 50%", zIndex: 10 + (2 - p.ring),
                  }}
                >
                  <div
                    style={{
                      position: "absolute", inset: 0, overflow: "hidden",
                      WebkitMaskImage: `url(${ATLAS_URL})`, maskImage: `url(${ATLAS_URL})`,
                      WebkitMaskSize: sprite.backgroundSize, maskSize: sprite.backgroundSize,
                      WebkitMaskPosition: sprite.backgroundPosition, maskPosition: sprite.backgroundPosition,
                      WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat",
                    }}
                  >
                    {/* la part de la carte qui tombe dans cet éclat */}
                    <div
                      style={{
                        position: "absolute",
                        left: `${((MIN_X - p.x) / p.w) * 100}%`,
                        top: `${((MIN_Y - p.y) / p.h) * 100}%`,
                        width: `${(SPAN_X / p.w) * 100}%`,
                        height: `${(SPAN_Y / p.h) * 100}%`,
                        borderRadius: radius,
                        overflow: "hidden",
                      }}
                    >
                      <Face card={card} h={box.h} />
                    </div>
                    {/* la matière du verre : la texture réelle de l'éclat, en reflet, et un voile froid */}
                    <div
                      style={{
                        position: "absolute", inset: 0, backgroundImage: `url(${ATLAS_URL})`,
                        backgroundSize: sprite.backgroundSize, backgroundPosition: sprite.backgroundPosition, backgroundRepeat: "no-repeat",
                        mixBlendMode: "screen", opacity: 0.55,
                      }}
                    />
                    <div
                      style={{
                        position: "absolute", inset: 0, mixBlendMode: "screen",
                        background: "linear-gradient(132deg, rgba(165,185,232,.22) 0%, rgba(165,185,232,.05) 30%, transparent 46%, transparent 60%, rgba(112,96,178,.12) 100%)",
                      }}
                    />
                  </div>
                </div>
              );
            })}

            {/* le réseau de fissures du verre, qui court depuis le point d'impact */}
            <svg
              viewBox={`0 0 ${CRACK.w} ${CRACK.h}`}
              preserveAspectRatio="none"
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible", zIndex: 30 }}
            >
              {cracks.map((c, n) => (
                <g key={n}>
                  {!c.fine && (
                    <path data-crack={n} d={c.d} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1} opacity={0}
                      fill="none" stroke="rgba(235,242,255,.3)" strokeWidth={2.4} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
                  )}
                  <path data-crack={n} d={c.d} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1} opacity={0}
                    fill="none" stroke="rgba(18,20,28,.55)" strokeWidth={c.fine ? 0.7 : 1.1} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
                  <path data-crack={n} d={c.d} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1} opacity={0}
                    fill="none" stroke="rgba(255,255,255,.95)" strokeWidth={c.fine ? 0.35 : 0.55} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
                </g>
              ))}
            </svg>
          </div>
        </div>
      </div>
      <div ref={flash} style={{ position: "absolute", inset: 0, background: FLASH_COLOR, opacity: 0 }} />
    </div>,
    document.body,
  );
}
