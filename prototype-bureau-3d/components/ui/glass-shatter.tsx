"use client";

import { useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";

// En trois temps : la carte cliquée vient au centre et grossit ; des fissures partent du point d'impact
// et courent sur toute la carte ; puis elle éclate en morceaux de verre pendant que la vue plonge dedans
// en accélérant jusqu'au blanc. Une pause, puis onDone (on change alors de page).

export interface ShatterCard {
  src: string;
  title?: string;
  caption?: string;
}
type Box = { x: number; y: number; w: number; h: number };

const COLS = 5;
const ROWS = 4;
const FOCUS_MS = 650; // la carte rejoint le centre et grossit
const CRACK_MS = 700; // les fissures se propagent depuis le point d'impact
const HOLD_MS = 350; // la carte fissurée tient, juste avant de céder
const BURST_MS = 650; // les éclats partent, la vue plonge
const PAUSE_MS = 1000; // pause sur le blanc avant la page
const FLASH_COLOR = "#f7f4ef"; // le fond des pages de réalisation

// Graine fixe : le motif de fissures est le même à chaque rendu (pas de saut entre deux rendus React).
function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

// Grille de points déformée, découpée en triangles : chaque triangle est un éclat.
function shards(originX: number, originY: number) {
  const r = rng(7);
  const pts: [number, number][][] = [];
  for (let j = 0; j <= ROWS; j++) {
    pts.push([]);
    for (let i = 0; i <= COLS; i++) {
      const edgeX = i === 0 || i === COLS;
      const edgeY = j === 0 || j === ROWS;
      const x = (i / COLS) * 100 + (edgeX ? 0 : (r() - 0.5) * (70 / COLS));
      const y = (j / ROWS) * 100 + (edgeY ? 0 : (r() - 0.5) * (70 / ROWS));
      pts[j].push([x, y]);
    }
  }
  const out: { poly: string; pts: [number, number][]; cx: number; cy: number; spin: number; tilt: number; far: number }[] = [];
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++) {
      const a = pts[j][i], b = pts[j][i + 1], c = pts[j + 1][i + 1], d = pts[j + 1][i];
      const tris = r() > 0.5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]];
      for (const t of tris) {
        const cx = (t[0][0] + t[1][0] + t[2][0]) / 3;
        const cy = (t[0][1] + t[1][1] + t[2][1]) / 3;
        out.push({
          pts: t,
          poly: `polygon(${t.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(",")})`,
          cx,
          cy,
          spin: (r() - 0.5) * 140,
          tilt: (r() - 0.5) * 120,
          far: 0.6 + r() * 0.9 + Math.hypot(cx - originX, cy - originY) / 120,
        });
      }
    }
  return out;
}

// Les lignes de casse : les arêtes intérieures des éclats (sans le bord de la carte), chacune une fois,
// rangées par distance au point d'impact pour que la fissure se propage depuis là.
function crackLines(pieces: ReturnType<typeof shards>, ox: number, oy: number) {
  const seen = new Set<string>();
  const out: { x1: number; y1: number; x2: number; y2: number; d: number }[] = [];
  const onBorder = (a: [number, number], b: [number, number]) =>
    (a[0] === b[0] && (a[0] === 0 || a[0] === 100)) || (a[1] === b[1] && (a[1] === 0 || a[1] === 100));
  for (const p of pieces)
    for (let i = 0; i < 3; i++) {
      let a = p.pts[i], b = p.pts[(i + 1) % 3];
      if (onBorder(a, b)) continue;
      const key = [a, b].map((q) => q.map((v) => v.toFixed(2)).join(",")).sort().join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      // la fissure part du bout le plus proche de l'impact
      if (Math.hypot(b[0] - ox, b[1] - oy) < Math.hypot(a[0] - ox, a[1] - oy)) [a, b] = [b, a];
      out.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1], d: Math.hypot(a[0] - ox, a[1] - oy) });
    }
  // quelques éclats fins depuis le point d'impact, comme un impact réel
  const r = rng(11);
  for (let i = 0; i < 9; i++) {
    const ang = (i / 9) * Math.PI * 2 + r() * 0.5;
    const len = 8 + r() * 14;
    out.push({ x1: ox, y1: oy, x2: ox + Math.cos(ang) * len, y2: oy + Math.sin(ang) * len * 1.3, d: 0 });
  }
  return out.sort((u, v) => u.d - v.d);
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
  onDone,
}: {
  card: ShatterCard;
  box: Box;
  /** Point d'impact, en % de la carte (là où on a cliqué). */
  origin: { x: number; y: number };
  onDone: () => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const move = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const whole = useRef<HTMLDivElement>(null);
  const pieces = useMemo(() => shards(origin.x, origin.y), [origin.x, origin.y]);
  const lines = useMemo(() => crackLines(pieces, origin.x, origin.y), [pieces, origin.x, origin.y]);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const el = wrap.current;
    const mover = move.current;
    if (!el || !mover) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      done.current();
      return;
    }
    const timers: number[] = [];
    const at = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));
    const kids = Array.from(el.querySelectorAll<HTMLElement>("[data-shard]"));
    const cracks = Array.from(el.querySelectorAll<SVGLineElement>("[data-crack]"));
    const maxD = Math.max(1, ...lines.map((l) => l.d));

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

    // 2. Les fissures courent depuis le point d'impact ; la carte tremble à peine au premier choc.
    at(FOCUS_MS, () => {
      el.animate(
        [{ transform: "translate(0,0)" }, { transform: "translate(-2px,1px)" }, { transform: "translate(2px,-1px)" }, { transform: "translate(0,0)" }],
        { duration: 160, easing: "linear" },
      );
      cracks.forEach((c, n) => {
        const l = lines[Math.floor(n / 2)];
        c.animate([{ strokeDashoffset: 1, opacity: 1 }, { strokeDashoffset: 0, opacity: 1 }], {
          duration: 220,
          delay: (l.d / maxD) * (CRACK_MS - 220),
          easing: "cubic-bezier(.3,.7,.4,1)",
          fill: "forwards",
        });
      });
    });

    // 3. La casse : chaque éclat part loin de l'impact en tournant, la vue plonge en accélérant, tout blanchit.
    at(FOCUS_MS + CRACK_MS + HOLD_MS, () => {
      el.querySelector("svg")?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: "forwards" });
      if (whole.current) whole.current.style.visibility = "hidden";
      kids.forEach((kid) => (kid.style.visibility = "visible"));
      kids.forEach((kid, n) => {
        const p = pieces[n];
        const vx = p.cx - origin.x || 1;
        const vy = p.cy - origin.y || 1;
        const len = Math.hypot(vx, vy);
        const dist = Math.max(box.w, box.h) * p.far;
        kid.animate(
          [
            { transform: "translate(0,0) rotate(0deg)", opacity: 1 },
            {
              transform: `translate(${(vx / len) * dist}px, ${(vy / len) * dist}px) rotate(${p.spin}deg) rotateX(${p.tilt}deg) scale(${0.6 + p.far * 0.4})`,
              opacity: 0,
            },
          ],
          { duration: BURST_MS, easing: "cubic-bezier(.55,0,1,.45)", fill: "forwards" },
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
    return () => timers.forEach(clearTimeout);
  }, [pieces, lines, origin.x, origin.y, box.x, box.y, box.w, box.h]);

  return createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: 100, pointerEvents: "all", perspective: 900 }} aria-hidden>
      <div ref={veil} style={{ position: "absolute", inset: 0, background: "#fff", opacity: 0 }} />
      <div
        ref={move}
        style={{ position: "absolute", left: box.x, top: box.y, width: box.w, height: box.h, transformOrigin: "50% 50%", transformStyle: "preserve-3d" }}
      >
      <div
        ref={wrap}
        style={{
          position: "absolute", inset: 0,
          transformOrigin: `${origin.x}% ${origin.y}%`, transformStyle: "preserve-3d",
          boxShadow: "0 30px 80px rgba(0,0,0,.18)", borderRadius: box.w * 0.04,
        }}
      >
        {/* la carte entière sous les éclats : pas de jointures visibles tant qu'elle n'a pas cédé */}
        <div ref={whole} style={{ position: "absolute", inset: 0, borderRadius: box.w * 0.04, overflow: "hidden" }}>
          <Face card={card} h={box.h} />
        </div>
        {pieces.map((p, i) => (
          <div
            key={i}
            data-shard
            style={{
              visibility: "hidden",
              position: "absolute", inset: 0, clipPath: p.poly, WebkitClipPath: p.poly,
              borderRadius: box.w * 0.04, overflow: "hidden",

            }}
          >
            <Face card={card} h={box.h} />
            {/* reflet de verre */}
            <div style={{ position: "absolute", inset: 0, background: `linear-gradient(${(i * 47) % 180}deg, rgba(255,255,255,.22), transparent 55%)` }} />
          </div>
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}>
          {lines.map((l, n) => (
            <g key={n}>
              {/* trait sombre + reflet clair : une fissure dans du verre */}
              <line data-crack x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1}
                stroke="rgba(20,20,20,.55)" strokeWidth={1.6} vectorEffect="non-scaling-stroke" opacity={0} />
              <line data-crack x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1}
                stroke="rgba(255,255,255,.95)" strokeWidth={0.7} vectorEffect="non-scaling-stroke" opacity={0} />
            </g>
          ))}
        </svg>
      </div>
      </div>
      <div ref={flash} style={{ position: "absolute", inset: 0, background: FLASH_COLOR, opacity: 0 }} />
    </div>,
    document.body,
  );
}
