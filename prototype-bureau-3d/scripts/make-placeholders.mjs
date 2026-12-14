// Génère des vidéos factices (zoom vers chaque objet) pour tester le bureau.
// Remplace-les ensuite par tes vraies vidéos, avec les mêmes noms de fichiers.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import ffmpeg from "ffmpeg-static";

const { scenes } = JSON.parse(readFileSync(new URL("../scenes.json", import.meta.url)));
const W = 1920, H = 1080, OUT_W = 1280, OUT_H = 720, FPS = 30, FRAMES = 45; // 1,5 s
const V = "public/videos", F = "public/frames", TMP = "public/frames/_base.png";
mkdirSync(V, { recursive: true });
mkdirSync(F, { recursive: true });

const run = (args) => execFileSync(ffmpeg, ["-y", "-loglevel", "error", ...args], { stdio: "inherit" });

// 1. Image du bureau : un fond, un « plateau », un carré coloré par objet.
const boxes = scenes
  .map((s) => {
    const bw = 220, bh = 160;
    const x = Math.round((s.x / 100) * W - bw / 2), y = Math.round((s.y / 100) * H - bh / 2);
    return `drawbox=x=${x}:y=${y}:w=${bw}:h=${bh}:color=${s.color}:t=fill,` +
      `drawbox=x=${x + 30}:y=${y + 30}:w=${bw - 60}:h=${bh - 60}:color=white@0.25:t=fill`;
  })
  .join(",");
run(["-f", "lavfi", "-i", `color=c=0xEDE6DA:s=${W}x${H}`,
  "-vf", `drawbox=x=0:y=${H * 0.45}:w=${W}:h=${H * 0.55}:color=0xD8CBB6:t=fill,${boxes}`,
  "-frames:v", "1", TMP]);

// 2. Un zoom de la vue d'ensemble vers le point (cx, cy) en %, avec un easing doux.
function zoomTo(file, cx, cy, maxZoom) {
  const p = `(on/${FRAMES - 1})`;
  const e = `(${p}*${p}*(3-2*${p}))`; // smoothstep
  const z = `1+${maxZoom - 1}*${e}`;
  const centerX = `(${W / 2}+(${(cx / 100) * W}-${W / 2})*${e})`;
  const centerY = `(${H / 2}+(${(cy / 100) * H}-${H / 2})*${e})`;
  run(["-loop", "1", "-i", TMP, "-vf",
    `scale=${W * 2}:${H * 2},zoompan=z='${z}':x='${centerX}*2-iw/zoom/2':y='${centerY}*2-ih/zoom/2':d=${FRAMES}:s=${OUT_W}x${OUT_H}:fps=${FPS},format=yuv420p`,
    "-frames:v", String(FRAMES), "-c:v", "libx264", "-crf", "26", "-movflags", "+faststart", file]);
}
const reverse = (src, dst) =>
  run(["-i", src, "-vf", "reverse", "-c:v", "libx264", "-crf", "26", "-movflags", "+faststart", dst]);
const frame = (src, dst, last) =>
  run([...(last ? ["-sseof", "-0.1"] : []), "-i", src, "-frames:v", "1", "-q:v", "3", "-update", "1", dst]);

// 3. Entrée : on arrive de loin (zoom arrière vers la vue d'ensemble).
zoomTo(`${V}/_tmp.mp4`, 50, 45, 3);
reverse(`${V}/_tmp.mp4`, `${V}/entree.mp4`);
frame(`${V}/entree.mp4`, `${F}/entree.debut.jpg`, false);
frame(`${V}/entree.mp4`, `${F}/bureau.jpg`, true);

// 4. Pour chaque objet : aller, retour, dernière image.
for (const s of scenes) {
  zoomTo(`${V}/${s.id}.mp4`, s.x, s.y, 4);
  reverse(`${V}/${s.id}.mp4`, `${V}/${s.id}-retour.mp4`);
  frame(`${V}/${s.id}.mp4`, `${F}/${s.id}.fin.jpg`, true);
  console.log("ok", s.id);
}
execFileSync(process.execPath, ["-e", `require("fs").rmSync("${V}/_tmp.mp4");require("fs").rmSync("${TMP}")`]);
console.log("Vidéos factices prêtes dans", V);
