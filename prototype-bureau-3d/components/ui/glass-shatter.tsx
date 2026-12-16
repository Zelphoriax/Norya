"use client";

import { useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { playCrack } from "./broken-by-design";

// En trois temps, comme une vitre qui reçoit un choc :
// 1. la carte cliquée vient au centre et grossit, le reste s'efface ;
// 2. la fracture : des fissures partent en étoile du point d'impact, puis des cercles les recoupent ;
// 3. la casse : la carte tombe en éclats taillés le long de ces fissures (petits près de l'impact,
//    grands vers les bords, arêtes nettes et brillantes), qui partent vers l'écran pendant que la vue
//    plonge en accélérant jusqu'au blanc. Une seconde de pause, puis onDone (on change de page).

export interface ShatterCard {
  src: string;
  title?: string;
  caption?: string;
}
type Box = { x: number; y: number; w: number; h: number };
type Pt = [number, number];

const FOCUS_MS = 650; // la carte rejoint le centre et grossit
const CRACK_MS = 800; // les fissures se propagent depuis le point d'impact
const HOLD_MS = 350; // la carte fissurée tient, juste avant de céder
const BURST_MS = 750; // les éclats partent, la vue plonge
const PAUSE_MS = 1000; // pause sur le blanc avant la page
const FLASH_COLOR = "#f7f4ef"; // le fond des pages de réalisation

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

// Découpe un polygone par le rectangle [0,W]×[0,H] (Sutherland–Hodgman).
function clipRect(poly: Pt[], W: number, H: number): Pt[] {
  const edges: [(p: Pt) => boolean, (a: Pt, b: Pt) => Pt][] = [
    [(p) => p[0] >= 0, (a, b) => [0, a[1] + ((b[1] - a[1]) * (0 - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= W, (a, b) => [W, a[1] + ((b[1] - a[1]) * (W - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= 0, (a, b) => [a[0] + ((b[0] - a[0]) * (0 - a[1])) / (b[1] - a[1]), 0]],
    [(p) => p[1] <= H, (a, b) => [a[0] + ((b[0] - a[0]) * (H - a[1])) / (b[1] - a[1]), H]],
  ];
  let out = poly;
  for (const [inside, cut] of edges) {
    const src = out;
    out = [];
    for (let i = 0; i < src.length; i++) {
      const a = src[i], b = src[(i + 1) % src.length];
      if (inside(b)) {
        if (!inside(a)) out.push(cut(a, b));
        out.push(b);
      } else if (inside(a)) out.push(cut(a, b));
    }
    if (!out.length) break;
  }
  return out;
}

const area = (p: Pt[]) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;

// La fracture d'une vitre : des rayons depuis l'impact, recoupés par des anneaux de plus en plus espacés.
// Repère : la carte fait W de large (W = 100 × largeur/hauteur) et 100 de haut, pour garder les angles vrais.
function fracture(ox: number, oy: number, W: number) {
  const r = rng(Math.round(ox * 131 + oy * 17) + 3);
  const H = 100;
  const n = 13; // fissures en étoile
  const angles = Array.from({ length: n }, (_, i) => ((i + (r() - 0.5) * 0.7) / n) * Math.PI * 2).sort((a, b) => a - b);
  const far = Math.max(...[[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => Math.hypot(x - ox, y - oy))) + 12;
  const rings = [0, 3.5 + r() * 2.5];
  while (rings[rings.length - 1] < far) rings.push(rings[rings.length - 1] * (1.5 + r() * 0.35) + 4 + r() * 4);
  // point de chaque fissure sur chaque anneau, légèrement décalé : les arêtes restent droites mais irrégulières
  const P: Pt[][] = angles.map((a) =>
    rings.map((rad, j) => {
      if (j === 0) return [ox, oy] as Pt;
      const k = rad * (1 + (r() - 0.5) * 0.22);
      const da = a + (r() - 0.5) * 0.12;
      return [ox + Math.cos(da) * k, oy + Math.sin(da) * k] as Pt;
    }),
  );

  const shards: { pts: Pt[]; cx: number; cy: number; ring: number }[] = [];
  const add = (poly: Pt[], ring: number) => {
    const c = clipRect(poly, W, H);
    if (c.length < 3 || area(c) < 0.6) return;
    const cx = c.reduce((s, p) => s + p[0], 0) / c.length;
    const cy = c.reduce((s, p) => s + p[1], 0) / c.length;
    shards.push({ pts: c, cx, cy, ring });
  };
  const lines: { a: Pt; b: Pt; ring: number; radial: boolean }[] = [];
  for (let i = 0; i < n; i++) {
    const i2 = (i + 1) % n;
    for (let j = 0; j < rings.length - 1; j++) {
      const a = P[i][j], b = P[i2][j], c = P[i2][j + 1], d = P[i][j + 1];
      lines.push({ a, b: d, ring: j, radial: true });
      if (j > 0) lines.push({ a, b, ring: j, radial: false });
      if (j === 0) add([a, c, d], 0);
      else if (r() < 0.4) {
        // certains morceaux se fendent encore en deux, en biais
        const diag = r() < 0.5;
        if (diag) { add([a, b, c], j); add([a, c, d], j); lines.push({ a, b: c, ring: j, radial: false }); }
        else { add([a, b, d], j); add([b, c, d], j); lines.push({ a: b, b: d, ring: j, radial: false }); }
      } else add([a, b, c, d], j);
    }
  }
  return { shards, lines, rings: rings.length, W, H };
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

  const W = 100 * (box.w / box.h);
  const ox = (origin.x / 100) * W;
  const oy = origin.y;
  const frac = useMemo(() => fracture(ox, oy, W), [ox, oy, W]);
  const flights = useMemo(() => {
    const r = rng(29);
    return frac.shards.map(() => ({ spin: (r() - 0.5) * 80, rx: (r() - 0.5) * 140, ry: (r() - 0.5) * 140, jitter: 0.75 + r() * 0.5 }));
  }, [frac]);

  useEffect(() => {
    const el = wrap.current;
    const mover = move.current;
    if (!el || !mover) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      done.current();
      return;
    }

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
    const lines = Array.from(el.querySelectorAll<SVGLineElement>("[data-crack]"));
    const rings = Math.max(2, frac.rings - 1);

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

    // 2. La fracture : les fissures en étoile filent depuis l'impact, puis les anneaux les recoupent.
    at(FOCUS_MS, () => {
      crack(0.3, 0.12);
      el.animate(
        [{ transform: "translate(0,0)" }, { transform: "translate(-2px,1px)" }, { transform: "translate(2px,-1px)" }, { transform: "translate(0,0)" }],
        { duration: 160, easing: "linear" },
      );
      el.querySelector("[data-impact]")?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 80, fill: "forwards" });
      lines.forEach((ln) => {
        const l = frac.lines[Number(ln.dataset.crack)];
        const t = l.ring / rings;
        // les rayons courent vers l'extérieur ; chaque anneau apparaît juste après que les rayons l'ont atteint
        const delay = l.radial ? t * CRACK_MS * 0.55 : CRACK_MS * 0.2 + t * CRACK_MS * 0.6;
        ln.animate([{ strokeDashoffset: 1, opacity: 1 }, { strokeDashoffset: 0, opacity: 1 }], {
          duration: l.radial ? 120 : 200,
          delay,
          easing: "cubic-bezier(.2,.8,.3,1)",
          fill: "forwards",
        });
      });
    });
    at(FOCUS_MS + CRACK_MS * 0.35, () => crack(0.12, 0.06));
    at(FOCUS_MS + CRACK_MS * 0.7, () => crack(0.1, 0.05));

    // 3. La casse : les éclats partent vers l'écran, les plus proches de l'impact les premiers et le plus fort.
    at(FOCUS_MS + CRACK_MS + HOLD_MS, () => {
      crack(0.45, 0.35);
      at(90, () => crack(0.25, 0.2));
      at(200, () => crack(0.15, 0.15));
      if (whole.current) whole.current.style.visibility = "hidden";
      el.querySelector("[data-cracks]")?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: "forwards" });
      shards.forEach((s, n) => {
        s.style.visibility = "visible";
        const sh = frac.shards[n];
        const f = flights[n];
        const vx = sh.cx - ox || 0.01;
        const vy = sh.cy - oy || 0.01;
        const len = Math.hypot(vx, vy);
        const near = 1 - Math.min(1, len / 120); // 1 près de l'impact
        const dist = Math.max(box.w, box.h) * (0.5 + near * 0.9) * f.jitter;
        const tz = 150 + near * 650;
        const fall = box.h * (0.25 + (1 - near) * 0.5); // les grands morceaux du bord retombent
        const pxu = box.w / W; // px par unité du repère
        s.animate(
          [
            { transform: "translate3d(0,0,0)", opacity: 1 },
            {
              transform: `translate3d(${(vx / len) * dist * 0.12}px, ${(vy / len) * dist * 0.12}px, ${tz * 0.15}px) rotate(${f.spin * 0.08}deg)`,
              opacity: 1,
              offset: 0.15,
            },
            {
              transform: `translate3d(${(vx / len) * dist}px, ${(vy / len) * dist + fall}px, ${tz}px) rotate(${f.spin}deg) rotateX(${f.rx}deg) rotateY(${f.ry}deg)`,
              opacity: 0,
            },
          ],
          { duration: BURST_MS, delay: (len * pxu) / 40, easing: "cubic-bezier(.45,0,.85,.55)", fill: "forwards" },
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
  }, [frac, flights, ox, oy, W, box.x, box.y, box.w, box.h, sound]);

  const radius = box.w * 0.04;
  // épaisseur d'un trait d'1 px à l'écran, une fois la carte agrandie au centre
  const u = 100 / (box.h * Math.min((typeof window === "undefined" ? 1280 : window.innerWidth) * 0.56 / box.w, (typeof window === "undefined" ? 720 : window.innerHeight) * 0.7 / box.h));
  const pct = (p: Pt) => `${((p[0] / W) * 100).toFixed(3)}% ${p[1].toFixed(3)}%`;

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

          {/* les éclats : chaque morceau de la carte, taillé droit le long des fissures */}
          {frac.shards.map((sh, n) => {
            const poly = `polygon(${sh.pts.map(pct).join(",")})`;
            // reflet propre à chaque éclat : chaque morceau renvoie la lumière sous un angle différent
            const ang = Math.round((Math.atan2(sh.cy - oy, sh.cx - ox) * 180) / Math.PI + 90);
            return (
              <div
                key={n}
                data-shard
                style={{
                  position: "absolute", inset: 0, visibility: "hidden", transformOrigin: `${((sh.cx / W) * 100).toFixed(2)}% ${sh.cy.toFixed(2)}%`,
                  filter: "drop-shadow(0 10px 14px rgba(0,0,0,.22))",
                }}
              >
                <div style={{ position: "absolute", inset: 0, clipPath: poly, WebkitClipPath: poly, borderRadius: radius, overflow: "hidden" }}>
                  <Face card={card} h={box.h} />
                  <div
                    style={{
                      position: "absolute", inset: 0, mixBlendMode: "screen",
                      background: `linear-gradient(${ang}deg, rgba(255,255,255,.28), rgba(210,225,255,.06) 35%, transparent 55%, rgba(255,255,255,.12))`,
                    }}
                  />
                  {/* l'arête du verre : un liseré clair et un trait sombre, comme la tranche d'un éclat */}
                  <svg viewBox={`0 0 ${W} 100`} preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
                    <polygon points={sh.pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="rgba(30,34,44,.4)" strokeWidth={1.8} vectorEffect="non-scaling-stroke" strokeLinejoin="miter" />
                    <polygon points={sh.pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="rgba(255,255,255,.9)" strokeWidth={0.9} vectorEffect="non-scaling-stroke" strokeLinejoin="miter" />
                  </svg>
                </div>
              </div>
            );
          })}

          {/* la fracture qui se propage, sur la carte encore entière */}
          <svg
            data-cracks
            viewBox={`0 0 ${W} 100`}
            preserveAspectRatio="none"
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "hidden", borderRadius: radius, zIndex: 3 }}
          >
            {frac.lines.map((l, n) => (
              <g key={n}>
                <line data-crack={n} x1={l.a[0]} y1={l.a[1]} x2={l.b[0]} y2={l.b[1]} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1} opacity={0}
                  stroke="rgba(20,22,30,.55)" strokeWidth={(l.radial ? 2 : 1.5) * u} strokeLinecap="round" />
                <line data-crack={n} x1={l.a[0]} y1={l.a[1]} x2={l.b[0]} y2={l.b[1]} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1} opacity={0}
                  stroke="rgba(255,255,255,.95)" strokeWidth={(l.radial ? 1 : 0.75) * u} strokeLinecap="round" />
              </g>
            ))}
            {/* l'impact : un petit étoilement blanc */}
            <circle cx={ox} cy={oy} r={1.6 * u} fill="rgba(255,255,255,.85)" data-impact opacity={0} />
          </svg>
        </div>
      </div>
      <div ref={flash} style={{ position: "absolute", inset: 0, background: FLASH_COLOR, opacity: 0 }} />
    </div>,
    document.body,
  );
}
