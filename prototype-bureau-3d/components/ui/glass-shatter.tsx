"use client";

import { useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";

// La carte cliquée se fissure, éclate en morceaux de verre, puis la vue plonge dedans en accélérant
// jusqu'au blanc de la page suivante. onDone est appelé à la fin (on change alors de page).

export interface ShatterCard {
  src: string;
  title?: string;
  caption?: string;
}
type Box = { x: number; y: number; w: number; h: number };

const COLS = 5;
const ROWS = 4;
const CRACK_MS = 220; // la carte se fissure
const BURST_MS = 620; // les éclats partent, la vue plonge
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
  const out: { poly: string; cx: number; cy: number; spin: number; tilt: number; far: number }[] = [];
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++) {
      const a = pts[j][i], b = pts[j][i + 1], c = pts[j + 1][i + 1], d = pts[j + 1][i];
      const tris = r() > 0.5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]];
      for (const t of tris) {
        const cx = (t[0][0] + t[1][0] + t[2][0]) / 3;
        const cy = (t[0][1] + t[1][1] + t[2][1]) / 3;
        out.push({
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
  const cracks = useRef<SVGSVGElement>(null);
  const pieces = useMemo(() => shards(origin.x, origin.y), [origin.x, origin.y]);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      done.current();
      return;
    }
    const kids = Array.from(el.querySelectorAll<HTMLElement>("[data-shard]"));
    const anims: Animation[] = [];
    // 1. Fissures : les éclats se décollent à peine, les lignes de casse apparaissent.
    kids.forEach((k, i) => {
      const p = pieces[i];
      const dx = (p.cx - origin.x) * 0.04;
      const dy = (p.cy - origin.y) * 0.04;
      anims.push(
        k.animate(
          [
            { transform: "translate(0,0) rotate(0deg)" },
            { transform: `translate(${dx}px, ${dy}px) rotate(${p.spin * 0.02}deg)`, offset: 1 },
          ],
          { duration: CRACK_MS, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" },
        ),
      );
    });
    if (cracks.current)
      anims.push(cracks.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: CRACK_MS * 0.6, fill: "forwards" }));

    // 2. Éclatement : chaque éclat part loin du point d'impact en tournant, la vue plonge en accélérant.
    const t = window.setTimeout(() => {
      if (cracks.current) cracks.current.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: "forwards" });
      kids.forEach((k, i) => {
        const p = pieces[i];
        const vx = p.cx - origin.x || 1;
        const vy = p.cy - origin.y || 1;
        const n = Math.hypot(vx, vy);
        const dist = Math.max(box.w, box.h) * p.far;
        k.animate(
          [
            { transform: `translate(${vx * 0.04}px, ${vy * 0.04}px) rotate(${p.spin * 0.02}deg)`, opacity: 1 },
            {
              transform: `translate(${(vx / n) * dist}px, ${(vy / n) * dist}px) rotate(${p.spin}deg) rotateX(${p.tilt}deg) scale(${0.6 + p.far * 0.4})`,
              opacity: 0,
            },
          ],
          { duration: BURST_MS, easing: "cubic-bezier(.55,0,1,.45)", fill: "forwards" },
        );
      });
      // zoom « ultra accéléré » : lent au départ puis tout à coup très rapide
      el.animate([{ transform: "scale(1)" }, { transform: "scale(9)" }], {
        duration: BURST_MS,
        easing: "cubic-bezier(.8,0,1,.6)",
        fill: "forwards",
      });
      flash.current?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.45 }, { opacity: 1 }], {
        duration: BURST_MS,
        easing: "ease-in",
        fill: "forwards",
      });
    }, CRACK_MS);
    const end = window.setTimeout(() => done.current(), CRACK_MS + BURST_MS);
    return () => {
      clearTimeout(t);
      clearTimeout(end);
      anims.forEach((a) => a.cancel());
    };
  }, [pieces, origin.x, origin.y, box.w, box.h]);

  // Lignes de casse : du point d'impact vers les sommets des éclats.
  const lines = pieces.map((p, i) => (
    <line key={i} x1={origin.x} y1={origin.y} x2={p.cx} y2={p.cy} stroke="rgba(255,255,255,.85)" strokeWidth={0.35} />
  ));

  return createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: 100, pointerEvents: "all", perspective: 900 }} aria-hidden>
      <div
        ref={wrap}
        style={{
          position: "absolute", left: box.x, top: box.y, width: box.w, height: box.h,
          transformOrigin: `${origin.x}% ${origin.y}%`, transformStyle: "preserve-3d",
        }}
      >
        {pieces.map((p, i) => (
          <div
            key={i}
            data-shard
            style={{
              position: "absolute", inset: 0, clipPath: p.poly, WebkitClipPath: p.poly,
              borderRadius: box.w * 0.04, overflow: "hidden",
              filter: "drop-shadow(0 0 .5px rgba(255,255,255,.9))",
            }}
          >
            <Face card={card} h={box.h} />
            {/* reflet de verre */}
            <div style={{ position: "absolute", inset: 0, background: `linear-gradient(${(i * 47) % 180}deg, rgba(255,255,255,.22), transparent 55%)` }} />
          </div>
        ))}
        <svg ref={cracks} viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0 }}>
          {lines}
        </svg>
      </div>
      <div ref={flash} style={{ position: "absolute", inset: 0, background: FLASH_COLOR, opacity: 0 }} />
    </div>,
    document.body,
  );
}
