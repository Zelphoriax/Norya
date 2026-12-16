"use client";

/**
 * Edge Blur Marquee Hero, d'après Cycloto (https://cycloto.com).
 *
 * Adapté pour le prototype Norya : le projet n'utilise ni Tailwind ni shadcn, donc les classes
 * Tailwind d'origine sont remplacées par des styles en ligne (aucune dépendance à ajouter).
 * Ajouts :
 *  - chaque image peut porter un titre et une légende, dessinés sur la carte (la carte devient une présentation) ;
 *  - onCardClick : un clic (sans glisser) sur une carte renvoie la carte cliquée ;
 *  - les coordonnées du pointeur tiennent compte d'un parent agrandi par transform (l'écran zoomé du bureau).
 *
 * Rangées d'images qui défilent sans fin ; le centre reste net, les bords se courbent en tunnel
 * et fondent (flou, étirement, irisation). WebGL en une passe, repli CSS si WebGL manque.
 */

import * as React from "react";
import { useEffect, useRef, useState } from "react";

export interface EdgeBlurMarqueeImage {
  src: string;
  alt?: string;
  /** Titre dessiné sous l'image, sur la carte. */
  title?: string;
  /** Petite ligne sous le titre. */
  caption?: string;
  /** Identifiant libre, renvoyé par onCardClick. */
  id?: string;
}

export interface EdgeBlurMarqueeHeroProps {
  images?: EdgeBlurMarqueeImage[];
  rowImages?: EdgeBlurMarqueeImage[][];
  rows?: number;
  directions?: Array<"ltr" | "rtl">;
  repeatRows?: boolean;
  speed?: number;
  draggable?: boolean;
  dragMode?: "row" | "all";
  hoverPause?: boolean;
  cardWidth?: number;
  cardHeight?: number;
  phoneCardWidth?: number;
  phoneCardHeight?: number;
  cardGap?: number;
  rowGap?: number;
  radius?: number;
  sharp?: number;
  curve?: number;
  depth?: number;
  blur?: number;
  stretch?: number;
  smear?: number;
  rainbow?: number;
  wobble?: number;
  sideFade?: number;
  edgeFade?: number;
  backdrop?: boolean;
  backdropShape?: "rect" | "oval";
  backdropWidth?: number;
  backdropHeight?: number;
  backdropSoftness?: number;
  backdropOpacity?: number;
  backdropBlur?: number;
  headline?: string;
  headlineAs?: "h1" | "h2" | "p";
  subheadline?: string;
  buttonText?: string;
  buttonHref?: string;
  buttonNewTab?: boolean;
  contentWidth?: number;
  phoneTextScale?: number;
  children?: React.ReactNode;
  background?: string;
  backdropColor?: string;
  headlineColor?: string;
  subheadlineColor?: string;
  buttonColor?: string;
  buttonTextColor?: string;
  /** Couleur du bandeau de texte des cartes, et du texte. */
  cardBandColor?: string;
  cardTextColor?: string;
  cardSubColor?: string;
  /** Clic sur une carte (pas déclenché après un glissement), avec sa place à l'écran (px de la fenêtre). */
  onCardClick?: (
    image: EdgeBlurMarqueeImage,
    box: { x: number; y: number; w: number; h: number; /** point cliqué, en % de la carte */ px: number; py: number },
  ) => void;
  /** Masque tout le ruban (fondu), par ex. pendant une animation de sortie. */
  hidden?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

// ---------- petits outils ----------

function mod(n: number, m: number) {
  return ((n % m) + m) % m;
}
function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}
function rotate<T>(list: T[], by: number) {
  if (!list.length) return list;
  const k = mod(by, list.length);
  return list.slice(k).concat(list.slice(0, k));
}

const srOnly: React.CSSProperties = {
  position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden",
  clip: "rect(0,0,0,0)", whiteSpace: "nowrap", border: 0,
};

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return reduced;
}

function useInView(ref: React.RefObject<HTMLElement | null>) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return inView;
}

const warned = new Set<string>();
function warnOnce(key: string, msg: string) {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn("[EdgeBlurMarqueeHero] " + msg);
}

// ---------- WebGL ----------

const VERT = "attribute vec2 aPos; void main() { gl_Position = vec4(aPos, 0.0, 1.0); }";

const FRAG = `
precision highp float;
uniform vec2 uRes; uniform vec2 uCard; uniform vec2 uGrid;
uniform vec4 uPos; uniform vec4 uCnt; uniform vec4 uOff;
uniform float uRows; uniform float uPitch; uniform float uStep; uniform float uRadius;
uniform float uBlur; uniform float uStretch; uniform float uSmear; uniform float uRainbow;
uniform float uFade; uniform float uFadeY; uniform float uTime; uniform float uWobble;
uniform float uEdge; uniform float uStart; uniform float uDepth; uniform float uCurve; uniform float uRepeat;
uniform sampler2D uTex;
float pick(vec4 v, float r) { return r < 0.5 ? v.x : (r < 1.5 ? v.y : (r < 2.5 ? v.z : v.w)); }
float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
vec4 card(vec2 q) {
  vec2 c = uRes * 0.5;
  float dy = q.y - c.y;
  float rr = floor(dy / uPitch + uRows * 0.5);
  if (uRepeat < 0.5 && (rr < 0.0 || rr > uRows - 1.0)) return vec4(0.0);
  float rc = (rr - (uRows - 1.0) * 0.5) * uPitch;
  float r = rr - uRows * floor((rr + 0.5) / uRows);
  float f = (q.x - c.x) / uStep + pick(uPos, r);
  float s = floor(f + 0.5);
  vec2 l = vec2((f - s) * uStep, dy - rc);
  float a = clamp(0.5 - box(l, uCard * 0.5, uRadius), 0.0, 1.0);
  if (a <= 0.0) return vec4(0.0);
  float cnt = max(pick(uCnt, r), 1.0);
  float idx = floor(mod(s + 0.5, cnt)) + pick(uOff, r);
  float col = floor(mod(idx + 0.5, uGrid.x));
  float row = floor((idx + 0.5) / uGrid.x);
  vec2 uv = clamp(l / uCard + 0.5, 0.002, 0.998);
  vec3 rgb = texture2D(uTex, (vec2(col, row) + uv) / uGrid).rgb;
  return vec4(rgb * a, a);
}
vec2 warp(vec2 d, float k, float e) {
  float e2 = e * e;
  float ny = min(abs(d.y) / max(1.0, uRes.y * 0.5), 1.2);
  float z = 1.0 + uDepth * e2 * k;
  float sy = d.y / (z * (1.0 + uStretch * e2 * k * (0.55 + 0.45 * ny)));
  float sx = d.x * (1.0 - uSmear * e2 * k * 0.35) / z;
  sx += uWobble * e * uCard.x * 0.05 * sin(d.y * 6.0 / uCard.y + uTime * 1.3);
  sy += uWobble * e * uCard.y * 0.03 * sin(d.x * 4.0 / uCard.x - uTime * 1.1);
  return uRes * 0.5 + vec2(sx, sy);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 d0 = p - uRes * 0.5;
  float xn = d0.x / uEdge;
  vec2 d = vec2(d0.x, d0.y / (1.0 + uCurve * xn * xn));
  float e = smoothstep(uStart, 1.1, abs(d.x) / uEdge);
  vec4 col;
  if (e < 0.003) {
    col = card(uRes * 0.5 + d);
  } else {
    vec3 acc = vec3(0.0); vec3 ws = vec3(0.0); float aSum = 0.0;
    float dir = d.x < 0.0 ? -1.0 : 1.0;
    for (int i = 0; i < 12; i++) {
      float t = float(i) / 11.0;
      float k = 1.0 + (t - 0.5) * uRainbow * 0.9;
      vec2 j = vec2((t - 0.5) * uBlur * e * 2.0 * dir, (fract(t * 7.13) - 0.5) * uBlur * e * 0.7);
      vec4 sm = card(warp(d + j, k, e));
      vec3 w = vec3(1.0 - smoothstep(0.0, 0.55, t), 1.0 - abs(t - 0.5) * 1.8, smoothstep(0.45, 1.0, t));
      w = mix(vec3(1.0), max(w, 0.0), clamp(uRainbow, 0.0, 1.0));
      acc += sm.rgb * w; ws += w; aSum += sm.a;
    }
    col = vec4(acc / max(ws, vec3(0.0001)), aSum / 12.0);
  }
  float fx = p.x / uRes.x;
  float fy = p.y / uRes.y;
  float fd = max(uFade, 0.0001);
  float fe = max(uFadeY, 0.0001);
  col *= smoothstep(0.0, fd, fx) * smoothstep(0.0, fd, 1.0 - fx);
  col *= smoothstep(0.0, fe, fy) * smoothstep(0.0, fe, 1.0 - fy);
  gl_FragColor = col;
}
`;

const UNIFORMS = [
  "uRes", "uCard", "uGrid", "uPos", "uCnt", "uOff", "uRows", "uPitch", "uStep", "uRadius",
  "uBlur", "uStretch", "uSmear", "uRainbow", "uFade", "uFadeY", "uTime", "uWobble", "uEdge",
  "uStart", "uDepth", "uCurve", "uRepeat", "uTex",
] as const;

interface GLState {
  gl: WebGLRenderingContext;
  prog: WebGLProgram;
  vs: WebGLShader;
  fs: WebGLShader;
  buf: WebGLBuffer;
  tex: WebGLTexture;
  u: Record<string, WebGLUniformLocation | null>;
  maxTex: number;
}
interface GLParts {
  prog?: WebGLProgram | null;
  vs?: WebGLShader | null;
  fs?: WebGLShader | null;
  buf?: WebGLBuffer | null;
  tex?: WebGLTexture | null;
}

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function freeGL(gl: WebGLRenderingContext, parts: GLParts) {
  if (gl.isContextLost()) return;
  gl.useProgram(null);
  if (parts.prog) {
    if (parts.vs) gl.detachShader(parts.prog, parts.vs);
    if (parts.fs) gl.detachShader(parts.prog, parts.fs);
    gl.deleteProgram(parts.prog);
  }
  if (parts.vs) gl.deleteShader(parts.vs);
  if (parts.fs) gl.deleteShader(parts.fs);
  if (parts.buf) gl.deleteBuffer(parts.buf);
  if (parts.tex) gl.deleteTexture(parts.tex);
}

function initGL(canvas: HTMLCanvasElement): GLState | null {
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, antialias: false, alpha: true });
  if (!gl) return null;
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  const prog = vs && fs ? gl.createProgram() : null;
  if (!vs || !fs || !prog) {
    freeGL(gl, { vs, fs, prog });
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    freeGL(gl, { vs, fs, prog });
    return null;
  }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  const tex = gl.createTexture();
  if (!buf || !tex) {
    freeGL(gl, { vs, fs, prog, buf, tex });
    return null;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const u: Record<string, WebGLUniformLocation | null> = {};
  UNIFORMS.forEach((n) => (u[n] = gl.getUniformLocation(prog, n)));
  const maxTex = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048);
  return { gl, prog, vs, fs, buf, tex, u, maxTex };
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => {
      warnOnce("img:" + src, "Image failed to load (check the URL and CORS): " + src);
      resolve(null);
    };
    img.src = src;
  });
}

interface CardStyle {
  band: string;
  text: string;
  sub: string;
  titleFont: string;
  subFont: string;
}

// Part de la carte occupée par l'image quand la carte porte un titre (le reste est le bandeau de texte).
const IMAGE_SHARE = 0.76;

// Range toutes les cartes (image recadrée + bandeau titre) dans une seule grande image.
async function buildAtlas(list: EdgeBlurMarqueeImage[], ratio: number, maxTex: number, cs: CardStyle) {
  const n = Math.max(1, list.length);
  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  let cw = Math.min(900, Math.floor(maxTex / cols));
  let ch = Math.round(cw / ratio);
  if (ch * rows > maxTex) {
    ch = Math.floor(maxTex / rows);
    cw = Math.round(ch * ratio);
  }
  const canvas = document.createElement("canvas");
  canvas.width = cols * cw;
  canvas.height = rows * ch;
  const ctx = canvas.getContext("2d");
  const imgs = await Promise.all(list.map((p) => loadImage(p.src)));
  if (typeof document !== "undefined" && document.fonts) await document.fonts.ready;
  if (!ctx) return null;
  imgs.forEach((img, i) => {
    const p = list[i];
    const x = (i % cols) * cw;
    const y = Math.floor(i / cols) * ch;
    const hasText = !!(p.title || p.caption);
    const ih = hasText ? Math.round(ch * IMAGE_SHARE) : ch;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, cw, ch);
    ctx.clip();
    ctx.fillStyle = hasText ? cs.band : "#808080";
    ctx.fillRect(x, y, cw, ch);
    if (img && img.naturalWidth) {
      // recadrage « cover », calé en haut pour garder l'en-tête des captures de site
      const s = Math.max(cw / img.naturalWidth, ih / img.naturalHeight);
      const w = img.naturalWidth * s;
      const h = img.naturalHeight * s;
      ctx.drawImage(img, x + (cw - w) / 2, y, w, h);
    }
    if (hasText) {
      ctx.fillStyle = cs.band;
      ctx.fillRect(x, y + ih, cw, ch - ih);
      ctx.fillStyle = "rgba(0,0,0,.06)";
      ctx.fillRect(x, y + ih, cw, Math.max(1, Math.round(ch * 0.003)));
      const pad = Math.round(cw * 0.055);
      const band = ch - ih;
      if (p.title) {
        ctx.fillStyle = cs.text;
        ctx.font = `${Math.round(band * 0.32)}px ${cs.titleFont}`;
        ctx.textBaseline = "alphabetic";
        ctx.fillText(p.title, x + pad, y + ih + band * 0.48, cw - pad * 2);
      }
      if (p.caption) {
        ctx.fillStyle = cs.sub;
        ctx.font = `${Math.round(band * 0.16)}px ${cs.subFont}`;
        ctx.fillText(p.caption, x + pad, y + ih + band * 0.78, cw - pad * 2);
      }
    }
    ctx.restore();
  });
  return { canvas, cols, rows };
}

// ---------- composant ----------

export function EdgeBlurMarqueeHero({
  images = [],
  rowImages,
  rows = 3,
  directions = ["ltr", "rtl", "ltr"],
  repeatRows = false,
  speed = 36,
  draggable = true,
  dragMode = "row",
  hoverPause = false,
  cardWidth = 360,
  cardHeight = 270,
  phoneCardWidth = 170,
  phoneCardHeight = 130,
  cardGap = 28,
  rowGap = 28,
  radius = 22,
  sharp = 52,
  curve = 90,
  depth = 70,
  blur = 18,
  stretch = 140,
  smear = 55,
  rainbow = 75,
  wobble = 20,
  sideFade = 4,
  edgeFade = 6,
  backdrop = true,
  backdropShape = "rect",
  backdropWidth = 56,
  backdropHeight = 62,
  backdropSoftness = 20,
  backdropOpacity = 92,
  backdropBlur = 10,
  headline = "",
  headlineAs = "h1",
  subheadline = "",
  buttonText = "",
  buttonHref,
  buttonNewTab = false,
  contentWidth = 640,
  phoneTextScale = 60,
  children,
  background = "#FFFFFF",
  backdropColor,
  headlineColor = "#0E0F12",
  subheadlineColor = "#4A4D55",
  buttonColor = "#0E0F12",
  buttonTextColor = "#FFFFFF",
  cardBandColor = "#FFFFFF",
  cardTextColor = "#1f1d1a",
  cardSubColor = "#6b665d",
  onCardClick,
  hidden = false,
  className = "",
  style,
}: EdgeBlurMarqueeHeroProps) {
  const reduceMotion = useReducedMotion();
  const hintId = "ebm-hint-" + React.useId().replace(/[^a-zA-Z0-9]/g, "");
  const rowCount = clamp(Math.round(rows || 3), 1, 3);

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inView = useInView(rootRef);

  const clean = (list?: EdgeBlurMarqueeImage[]) => (list || []).filter((p) => p && p.src);
  const perRow = (rowImages || []).map(clean);
  const firstList = perRow.find((l) => l.length) || clean(images);
  const rowLists: EdgeBlurMarqueeImage[][] = [];
  for (let r = 0; r < rowCount; r++) {
    if (perRow[r] && perRow[r].length) rowLists.push(perRow[r]);
    else rowLists.push(rotate(firstList, Math.ceil((firstList.length * r) / rowCount)));
  }
  const hasImages = firstList.length > 0;
  const counts = rowLists.map((l) => l.length);
  const offsets: number[] = [];
  let total = 0;
  rowLists.forEach((l) => {
    offsets.push(total);
    total += l.length;
  });
  const allCards = rowLists.reduce((acc: EdgeBlurMarqueeImage[], l) => acc.concat(l), []);
  const srcKey = allCards.map((p) => `${p.src}#${p.title || ""}#${p.caption || ""}`).join("|");
  const cardStyleKey = `${cardBandColor}|${cardTextColor}|${cardSubColor}`;

  // ---- Taille (en px de mise en page, hors agrandissement éventuel du parent) ----
  const [size, setSize] = useState({ w: 1200, h: 760 });
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const read = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (w > 0 && h > 0) setSize({ w, h });
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const small = size.w < 810;
  const gapY = small ? Math.round(rowGap * 0.6) : rowGap;
  const gapX = small ? Math.round(cardGap * 0.6) : cardGap;
  const cardW = Math.max(24, small ? phoneCardWidth : cardWidth);
  const cardH = Math.max(24, small ? phoneCardHeight : cardHeight);
  const pitch = cardH + gapY;
  const safeRatio = Math.round(clamp(cardW / cardH, 0.2, 5) * 50) / 50;
  const step = cardW + gapX;
  const edgeSpan = Math.max(size.w / 2, 300);

  const posRef = useRef([0.15, 0.55, 0.35, 0]);
  const velRef = useRef([0, 0, 0, 0]);
  const hoveredRef = useRef(false);
  const dragRef = useRef({
    active: false,
    rows: [] as number[],
    x: 0,
    starts: [] as number[],
    lastX: 0,
    lastT: 0,
    v: 0,
    downX: 0,
    downY: 0,
    downT: 0,
    moved: 0,
  });
  const [dragging, setDragging] = useState(false);

  const [glOk, setGlOk] = useState<boolean | null>(null);
  const glRef = useRef<GLState | null>(null);
  const atlasRef = useRef<{ cols: number; rows: number } | null>(null);
  const dirty = useRef(true);
  const kickRef = useRef<(() => void) | null>(null);
  const flatRow0 = useRef<HTMLDivElement>(null);
  const flatRow1 = useRef<HTMLDivElement>(null);
  const flatRow2 = useRef<HTMLDivElement>(null);
  const flatRowRefs = [flatRow0, flatRow1, flatRow2];
  const flat = glOk === false;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const state = initGL(canvas);
    glRef.current = state;
    setGlOk(!!state);
    if (!state) {
      warnOnce("nogl", "WebGL is not available, showing the simple version without the edge effect.");
      return;
    }
    const onLost = (e: Event) => {
      e.preventDefault();
      glRef.current = null;
      setGlOk(false);
    };
    canvas.addEventListener("webglcontextlost", onLost);
    return () => {
      canvas.removeEventListener("webglcontextlost", onLost);
      freeGL(state.gl, state);
      glRef.current = null;
    };
  }, []);

  useEffect(() => {
    const state = glRef.current;
    if (!glOk || !state || !allCards.length) return;
    let cancelled = false;
    const cs: CardStyle = {
      band: cardBandColor,
      text: cardTextColor,
      sub: cardSubColor,
      titleFont: "Georgia, 'Times New Roman', serif",
      subFont: "system-ui, -apple-system, 'Segoe UI', sans-serif",
    };
    buildAtlas(allCards, safeRatio, state.maxTex, cs).then((atlas) => {
      if (cancelled || !atlas || !glRef.current) return;
      const gl = state.gl;
      gl.bindTexture(gl.TEXTURE_2D, state.tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.canvas);
      } catch (err) {
        warnOnce("upload:" + srcKey, "Images are not CORS-enabled, showing the simple version. " + String(err));
        setGlOk(false);
        return;
      }
      atlasRef.current = { cols: atlas.cols, rows: atlas.rows };
      dirty.current = true;
      if (kickRef.current) kickRef.current();
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glOk, srcKey, safeRatio, cardStyleKey]);

  const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 1.5) : 1;
  const params = {
    w: size.w, h: size.h, cardW, cardH, step, pitch, radius, rowCount, counts, offsets,
    dirs: directions,
    speed: reduceMotion ? 0 : speed,
    hoverPause,
    wobble: reduceMotion ? 0 : wobble,
    edgeSpan, repeatRows, sharp, curve, depth, blur, stretch, smear, rainbow, sideFade, edgeFade,
  };
  const paramsRef = useRef(params);
  paramsRef.current = params;
  useEffect(() => {
    dirty.current = true;
    if (kickRef.current) kickRef.current();
  });

  useEffect(() => {
    if (glOk === null) return;
    let raf = 0;
    let alive = true;
    let last = 0;

    const draw = (time: number) => {
      const pr = paramsRef.current;
      const pos = posRef.current;
      if (glOk === false) {
        for (let r = 0; r < pr.rowCount; r++) {
          const el = flatRowRefs[r].current;
          const n = pr.counts[r] || 1;
          if (!el) continue;
          const c0 = Math.ceil(pr.w / (2 * n * pr.step)) + 1;
          const t = pr.w / 2 - pr.cardW / 2 - (mod(pos[r], n) + c0 * n) * pr.step;
          el.style.transform = `translateX(${t.toFixed(2)}px)`;
        }
        return true;
      }
      const state = glRef.current;
      const atlas = atlasRef.current;
      const canvas = canvasRef.current;
      if (!state || !atlas || !canvas) return false;
      const W = Math.max(1, Math.round(pr.w * dpr));
      const H = Math.max(1, Math.round(pr.h * dpr));
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      const { gl, u } = state;
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(u.uRes, W, H);
      gl.uniform2f(u.uCard, pr.cardW * dpr, pr.cardH * dpr);
      gl.uniform2f(u.uGrid, atlas.cols, atlas.rows);
      gl.uniform4f(u.uPos, pos[0], pos[1], pos[2], pos[3]);
      gl.uniform4f(u.uCnt, pr.counts[0] || 1, pr.counts[1] || 1, pr.counts[2] || 1, 1);
      gl.uniform4f(u.uOff, pr.offsets[0] || 0, pr.offsets[1] || 0, pr.offsets[2] || 0, 0);
      gl.uniform1f(u.uRows, pr.rowCount);
      gl.uniform1f(u.uPitch, pr.pitch * dpr);
      gl.uniform1f(u.uStep, pr.step * dpr);
      gl.uniform1f(u.uRadius, Math.min(pr.radius, pr.cardW / 2, pr.cardH / 2) * dpr);
      gl.uniform1f(u.uBlur, pr.blur * dpr);
      gl.uniform1f(u.uStretch, pr.stretch / 100);
      gl.uniform1f(u.uDepth, pr.depth / 100);
      gl.uniform1f(u.uCurve, pr.curve / 100);
      gl.uniform1f(u.uRepeat, pr.repeatRows ? 1 : 0);
      gl.uniform1f(u.uSmear, pr.smear / 100);
      gl.uniform1f(u.uRainbow, pr.rainbow / 100);
      gl.uniform1f(u.uFade, pr.sideFade / 100);
      gl.uniform1f(u.uFadeY, pr.edgeFade / 100);
      gl.uniform1f(u.uTime, time / 1000);
      gl.uniform1f(u.uWobble, pr.wobble / 100);
      gl.uniform1f(u.uEdge, pr.edgeSpan * dpr);
      gl.uniform1f(u.uStart, clamp(pr.sharp / 100, 0, 0.95));
      gl.uniform1i(u.uTex, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return true;
    };

    const advance = (time: number) => {
      const pr = paramsRef.current;
      const dt = last ? Math.min(0.05, (time - last) / 1000) : 0;
      last = time;
      const pos = posRef.current;
      const vel = velRef.current;
      const drag = dragRef.current;
      const ease = 1 - Math.exp(-dt * 2.5);
      let moved = false;
      for (let r = 0; r < pr.rowCount; r++) {
        if (drag.active && drag.rows.indexOf(r) >= 0) continue;
        const sign = pr.dirs[r] === "rtl" ? 1 : -1;
        const paused = pr.hoverPause && hoveredRef.current;
        const target = paused ? 0 : (sign * pr.speed) / Math.max(1, pr.step);
        vel[r] += (target - vel[r]) * ease;
        if (Math.abs(vel[r]) > 0.00001) {
          pos[r] += vel[r] * dt;
          moved = true;
        }
      }
      return moved || drag.active;
    };

    const loop = (time: number) => {
      if (!alive) return;
      const moved = advance(time);
      if (moved || dirty.current || paramsRef.current.wobble > 0) {
        if (draw(time)) dirty.current = false;
      }
      raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (inView) return;
      cancelAnimationFrame(raf);
      const once = () => {
        if (!alive) return;
        if (draw(performance.now())) dirty.current = false;
        else raf = requestAnimationFrame(once);
      };
      raf = requestAnimationFrame(once);
    };
    kickRef.current = kick;
    if (inView) raf = requestAnimationFrame(loop);
    else kick();
    return () => {
      alive = false;
      kickRef.current = null;
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glOk, inView, dpr]);

  // ---- Pointeur : coordonnées locales en px de mise en page (le parent peut être agrandi) ----
  const local = (clientX: number, clientY: number) => {
    const el = rootRef.current;
    if (!el) return { x: 0, y: 0, k: 1 };
    const rect = el.getBoundingClientRect();
    const k = rect.width / Math.max(1, el.offsetWidth);
    return { x: (clientX - rect.left) / k, y: (clientY - rect.top) / k, k };
  };
  const rowAt = (y: number) => {
    const rr = Math.floor((y - size.h / 2) / pitch + rowCount / 2);
    return repeatRows ? mod(rr, rowCount) : clamp(rr, 0, rowCount - 1);
  };
  // Carte sous le pointeur (dans la partie nette du ruban), ou null.
  const cardAt = (x: number, y: number) => {
    const dx = x - size.w / 2;
    const xn = dx / edgeSpan;
    const dy = (y - size.h / 2) / (1 + (curve / 100) * xn * xn);
    const rr = Math.floor(dy / pitch + rowCount / 2);
    if (!repeatRows && (rr < 0 || rr > rowCount - 1)) return null;
    const r = mod(rr, rowCount);
    const rc = (rr - (rowCount - 1) / 2) * pitch;
    if (Math.abs(dy - rc) > cardH / 2) return null;
    const f = dx / step + posRef.current[r];
    const s = Math.floor(f + 0.5);
    if (Math.abs((f - s) * step) > cardW / 2) return null;
    const list = rowLists[r];
    if (!list.length) return null;
    return { card: list[mod(s, list.length)], cx: size.w / 2 + (s - posRef.current[r]) * step, cy: size.h / 2 + rc };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("a,button,input,textarea,select")) return;
    const p = local(e.clientX, e.clientY);
    const picked = dragMode === "all" ? Array.from({ length: rowCount }, (_, i) => i) : [rowAt(p.y)];
    dragRef.current = {
      active: draggable,
      rows: picked,
      x: p.x,
      starts: posRef.current.slice(),
      lastX: p.x,
      lastT: performance.now(),
      v: 0,
      downX: p.x,
      downY: p.y,
      downT: performance.now(),
      moved: 0,
    };
    if (draggable) {
      setDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    const p = local(e.clientX, e.clientY);
    if (!d.active) {
      // curseur « main » au-dessus d'une carte cliquable
      if (onCardClick && rootRef.current) rootRef.current.style.cursor = !hidden && cardAt(p.x, p.y) ? "pointer" : draggable ? "grab" : "default";
      return;
    }
    const now = performance.now();
    d.v = d.v * 0.4 + ((p.x - d.lastX) / Math.max(1, now - d.lastT)) * 0.6;
    d.moved = Math.max(d.moved, Math.abs(p.x - d.downX) + Math.abs(p.y - d.downY));
    d.lastX = p.x;
    d.lastT = now;
    d.rows.forEach((r) => {
      posRef.current[r] = d.starts[r] - (p.x - d.x) / step;
    });
    dirty.current = true;
  };
  const onPointerUp = (e?: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    const wasClick = !!e && d.moved < 6 && performance.now() - d.downT < 600 && d.downT > 0;
    if (d.active) {
      const fling = clamp((-d.v * 1000) / step, -25, 25);
      const stale = performance.now() - d.lastT > 80;
      d.rows.forEach((r) => {
        velRef.current[r] = stale || wasClick ? velRef.current[r] : fling;
      });
      d.active = false;
      setDragging(false);
    }
    d.downT = 0;
    if (wasClick && onCardClick && e && e.type === "pointerup" && !hidden) {
      const hit = cardAt(d.downX, d.downY);
      const el = rootRef.current;
      if (hit && el) {
        const rect = el.getBoundingClientRect();
        const k = rect.width / Math.max(1, el.offsetWidth);
        onCardClick(hit.card, {
          x: rect.left + (hit.cx - cardW / 2) * k,
          y: rect.top + (hit.cy - cardH / 2) * k,
          w: cardW * k,
          h: cardH * k,
          px: clamp(((d.downX - (hit.cx - cardW / 2)) / cardW) * 100, 0, 100),
          py: clamp(((d.downY - (hit.cy - cardH / 2)) / cardH) * 100, 0, 100),
        });
      }
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const push = e.key === "ArrowRight" ? 4 : -4;
    for (let r = 0; r < rowCount; r++) velRef.current[r] += push;
  };

  // ---- Texte ----
  const scale = small ? clamp(phoneTextScale, 20, 100) / 100 : 1;
  const HeadTag = headlineAs;
  const hint =
    "Flèches gauche et droite pour faire avancer le ruban." +
    (draggable ? " À la souris ou au doigt, faites glisser le ruban." : "");

  const softPct = clamp(backdropSoftness, 0, 50);
  const edge = (dir: string) =>
    `linear-gradient(${dir}, transparent 0%, #000 ${softPct}%, #000 ${100 - softPct}%, transparent 100%)`;
  const panelMask =
    backdropShape === "oval"
      ? `radial-gradient(closest-side, #000 ${100 - softPct * 2}%, transparent 100%)`
      : `${edge("to right")}, ${edge("to bottom")}`;
  const panelW = small ? Math.max(backdropWidth, 92) : backdropWidth;
  const centered: React.CSSProperties = {
    position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", pointerEvents: "none",
  };
  const panelBox: React.CSSProperties = {
    ...centered,
    width: `${clamp(panelW, 5, 100)}%`,
    height: `${clamp(backdropHeight, 5, 100)}%`,
    WebkitMaskImage: panelMask,
    maskImage: panelMask,
    WebkitMaskComposite: backdropShape === "oval" ? undefined : "source-in",
    maskComposite: backdropShape === "oval" ? undefined : "intersect",
  };

  const fadeX = clamp(sideFade, 0, 40);
  const fadeY = clamp(edgeFade, 0, 40);
  const flatMask =
    `linear-gradient(to right, transparent 0%, #000 ${fadeX}%, #000 ${100 - fadeX}%, transparent 100%), ` +
    `linear-gradient(to bottom, transparent 0%, #000 ${fadeY}%, #000 ${100 - fadeY}%, transparent 100%)`;

  const unique: EdgeBlurMarqueeImage[] = [];
  rowLists.forEach((l) =>
    l.forEach((p) => {
      const label = p.alt || p.title;
      if (label && !unique.some((x) => (x.alt || x.title) === label) && unique.length < 30) unique.push(p);
    })
  );

  const showText = !children && (headline || subheadline || buttonText);

  return (
    <div
      ref={rootRef}
      role="region"
      aria-roledescription="image marquee"
      aria-label={headline || "Ruban d'images"}
      aria-describedby={hintId}
      aria-keyshortcuts="ArrowLeft ArrowRight"
      tabIndex={0}
      onKeyDown={onKeyDown}
      onMouseEnter={() => (hoveredRef.current = true)}
      onMouseLeave={() => (hoveredRef.current = false)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => onPointerUp()}
      className={className}
      style={{
        position: "relative", width: "100%", height: "100%", overflow: "hidden", outline: "none",
        userSelect: "none", WebkitUserSelect: "none",
        background,
        touchAction: draggable ? "pan-y" : "auto",
        cursor: draggable ? (dragging ? "grabbing" : "grab") : "default",
        ...style,
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{
          position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", display: flat ? "none" : "block",
          opacity: hidden ? 0 : 1, transition: "opacity .28s ease",
        }}
      />

      {flat && hasImages && (
        <div
          aria-hidden="true"
          style={{
            position: "absolute", inset: 0, pointerEvents: "none",
            WebkitMaskImage: flatMask, maskImage: flatMask, WebkitMaskComposite: "source-in", maskComposite: "intersect",
          }}
        >
          {rowLists.map((list, r) => {
            const n = list.length || 1;
            const c0 = Math.ceil(size.w / (2 * n * step)) + 1;
            const copies = c0 * 2 + 1;
            const rc = (r - (rowCount - 1) / 2) * pitch;
            const tx = size.w / 2 - cardW / 2 - (mod(posRef.current[r], n) + c0 * n) * step;
            const items: React.ReactNode[] = [];
            for (let c = 0; c < copies; c++)
              list.forEach((p, i) => {
                const j = c * n + i;
                items.push(
                  <div
                    key={j}
                    style={{
                      position: "absolute", top: 0, left: j * step, width: cardW, height: cardH, borderRadius: radius,
                      overflow: "hidden", background: cardBandColor, display: "flex", flexDirection: "column",
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.src} alt="" draggable={false} style={{ width: "100%", flex: p.title ? `0 0 ${IMAGE_SHARE * 100}%` : 1, objectFit: "cover", objectPosition: "top" }} />
                    {p.title && (
                      <div style={{ padding: "4% 5.5%", color: cardTextColor }}>
                        <div style={{ fontFamily: "Georgia, serif", fontSize: cardH * 0.075 }}>{p.title}</div>
                        <div style={{ fontSize: cardH * 0.04, color: cardSubColor }}>{p.caption}</div>
                      </div>
                    )}
                  </div>
                );
              });
            return (
              <div
                key={r}
                ref={flatRowRefs[r]}
                style={{
                  position: "absolute", left: 0, pointerEvents: "none",
                  top: size.h / 2 + rc - cardH / 2, height: cardH, width: 1,
                  transform: `translateX(${tx.toFixed(2)}px)`,
                }}
              >
                {items}
              </div>
            );
          })}
        </div>
      )}

      {backdrop && backdropBlur > 0 && (
        <div aria-hidden="true" style={{ ...panelBox, backdropFilter: `blur(${backdropBlur}px)`, WebkitBackdropFilter: `blur(${backdropBlur}px)` }} />
      )}
      {backdrop && backdropOpacity > 0 && (
        <div aria-hidden="true" style={{ ...panelBox, background: backdropColor || background, opacity: clamp(backdropOpacity, 0, 100) / 100 }} />
      )}

      {(showText || children) && (
        <div
          style={{
            position: "absolute", inset: 0, zIndex: 2, display: "flex", alignItems: "center", justifyContent: "center",
            pointerEvents: "none", padding: small ? 20 : 32,
          }}
        >
          <div style={{ display: "flex", width: "100%", maxWidth: contentWidth, flexDirection: "column", alignItems: "center", gap: 16, textAlign: "center" }}>
            {children ? (
              <div style={{ pointerEvents: "auto" }}>{children}</div>
            ) : (
              <>
                {headline ? (
                  <HeadTag style={{ margin: 0, fontWeight: 600, lineHeight: 1, letterSpacing: "-0.04em", textWrap: "balance", fontSize: 64 * scale, color: headlineColor }}>
                    {headline}
                  </HeadTag>
                ) : null}
                {subheadline ? (
                  <p style={{ margin: 0, maxWidth: "90%", lineHeight: 1.6, textWrap: "pretty", fontSize: small ? 16 : 18, color: subheadlineColor }}>{subheadline}</p>
                ) : null}
                {buttonText ? (
                  <a
                    href={buttonHref || "#"}
                    target={buttonHref && buttonNewTab ? "_blank" : undefined}
                    rel={buttonHref && buttonNewTab ? "noopener noreferrer" : undefined}
                    onClick={buttonHref ? undefined : (e) => e.preventDefault()}
                    style={{
                      pointerEvents: "auto", marginTop: 8, display: "inline-flex", alignItems: "center", justifyContent: "center",
                      whiteSpace: "nowrap", borderRadius: 999, fontWeight: 500, textDecoration: "none",
                      padding: small ? "12px 20px" : "14px 24px", fontSize: small ? 14 : 16,
                      background: buttonColor, color: buttonTextColor,
                    }}
                  >
                    {buttonText}
                  </a>
                ) : null}
              </>
            )}
          </div>
        </div>
      )}

      <p id={hintId} style={srOnly}>
        {hint}
      </p>

      {unique.length > 0 && (
        <ul style={srOnly} aria-label="Images du ruban">
          {unique.map((p, i) => (
            <li key={i}>{p.alt || p.title}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default EdgeBlurMarqueeHero;
