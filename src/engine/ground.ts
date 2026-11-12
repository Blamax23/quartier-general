import { P, WALL, up, type Pt } from "./iso";
import { poly, rr } from "./pixel";
import { ctx2d, makeCanvas, makeRng, type Rng } from "./sprites";
import type { Light, Mode } from "./world";

type G = CanvasRenderingContext2D;

/** Ciel : dégradé lisse haut → horizon (la teinte d'ambiance ne s'y applique pas). */
const SKYG: Record<Mode, [string, string]> = {
  jour: ["#86c2f0", "#d6ecf8"],
  matin: ["#a4b6e2", "#fbe3c4"],
  soir: ["#4b4188", "#f2a97c"],
  nuit: ["#0b1030", "#28325f"],
};

/** Lointains : deux chaînes d'Alpes (m1 devant, m2 derrière), neige, lisière de forêt. */
const FAR: Record<Mode, { m1: string; m2: string; snow: string; f1: string; f2: string }> = {
  jour: { m1: "#b9cbe0", m2: "#cfdcea", snow: "#f6f9fc", f1: "#5f9a62", f2: "#6ea86e" },
  matin: { m1: "#bdb2cf", m2: "#d3c8dc", snow: "#fbf0e8", f1: "#5d8058", f2: "#6c8f64" },
  soir: { m1: "#6f5f92", m2: "#8a77a6", snow: "#e9c9c9", f1: "#3e5440", f2: "#4a6249" },
  nuit: { m1: "#26305a", m2: "#2e3966", snow: "#9aa6cc", f1: "#16281d", f2: "#1c3224" },
};

/** Crête douce : pics aléatoires reliés par des vallées en V adoucies, sommets enneigés. */
function softRidge(g: G, CW: number, CH: number, base: number, amp: number, c: string, snow: string, seed: number): void {
  const r = makeRng(seed);
  const pk: Pt[] = [];
  for (let x = -60; x < CW + 120; x += 90 + Math.floor(r.next() * 90)) pk.push([x, base - amp * (0.35 + r.next() * 0.65)]);
  const sl = base - amp * 0.7;
  for (let i = 0; i < pk.length - 1; i++) {
    const [x0, y0] = pk[i];
    const [x1, y1] = pk[i + 1];
    const vy = Math.max(y0, y1) + amp * 0.25;
    for (let xx = Math.max(0, Math.ceil(x0)); xx < Math.min(CW, x1); xx++) {
      const t = (xx - x0) / (x1 - x0);
      const y = t < 0.5 ? y0 + (vy - y0) * (t * 2) : vy + (y1 - vy) * ((t - 0.5) * 2);
      const yy = Math.round(y);
      g.fillStyle = c;
      g.fillRect(xx, yy, 1, CH - yy);
      if (yy < sl) {
        g.fillStyle = snow;
        g.fillRect(xx, yy, 1, Math.round(sl - yy));
      }
    }
  }
}

function crown(g: G, X: number, Y: number, r: number, c: string): void {
  g.fillStyle = c;
  for (let dy = -r; dy <= r; dy++) {
    const w = Math.round(Math.sqrt(r * r - dy * dy));
    g.fillRect(X - w, Y + dy, w * 2, 1);
  }
}

function roundTree(g: G, X: number, Y: number, r: number, c: string, c2: string): void {
  const k = Math.min(4, Math.floor(r / 2));
  g.fillStyle = "#5a3a24";
  g.fillRect(X - 1, Y - 7, 3, 7);
  g.fillStyle = "#1f3a22";
  rr(g, X - r - 1, Y - 7 - 2 * r - 1, 2 * r + 2, 2 * r + 2, k);
  g.fillStyle = c;
  rr(g, X - r, Y - 7 - 2 * r, 2 * r, 2 * r, k);
  g.fillStyle = c2;
  rr(g, X - r + 2, Y - 7 - 2 * r + 2, r, r - 1, 2);
  g.fillStyle = "rgba(0,0,0,.18)";
  rr(g, X - r + 1, Y - 1, 2 * r - 2, 3, 1);
}

function pine(g: G, X: number, Y: number, h: number, c: string, c2: string): void {
  g.fillStyle = "#4a3020";
  g.fillRect(X - 1, Y - 4, 2, 4);
  for (let k = 0; k < h; k++) {
    const w = Math.floor((h - k) * 0.42) + 1;
    g.fillStyle = k % 6 < 2 ? c2 : c;
    g.fillRect(X - w, Y - 4 - k, w * 2, 1);
  }
}

function sun(g: G, X: number, Y: number, m: Mode): void {
  const c =
    m === "jour" ? ["#fff8d8", "#ffe89a", "#ffd86a"] : m === "matin" ? ["#fff3dc", "#ffd79a", "#ffb878"] : ["#ffe6c0", "#ffad78", "#f2806a"];
  crown(g, X, Y, 15, c[2]);
  crown(g, X, Y, 12, c[1]);
  crown(g, X, Y, 8, c[0]);
}

function moon(g: G, X: number, Y: number): void {
  crown(g, X, Y, 10, "#e6eaf6");
  g.fillStyle = "#c9cee3";
  for (const [a, b, r] of [[-4, -3, 3], [3, 2, 2], [-1, 5, 2]]) g.fillRect(X + a, Y + b, r, r);
}

/** Contour du terrain (bâtiment compris, ciel exclu), en coordonnées de scène. */
const GROUND = (): Pt[] => [
  up(P(-0.3, 26), WALL + 1),
  up(P(-0.3, -0.3), WALL + 1),
  up(P(48, -0.3), WALL + 1),
  P(52, -4),
  P(400, -4),
  P(400, 400),
  P(-4, 400),
  P(-4, 28),
];

/** Pose un chemin de découpe sur le sol et le bâtiment (le ciel reste hors teinte). Le ctx est en coordonnées de scène. */
export function groundClip(g: Pick<G, "beginPath" | "moveTo" | "lineTo" | "closePath" | "clip">): void {
  g.beginPath();
  GROUND().forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  g.closePath();
  g.clip();
}

/** Positions des réverbères le long de la route. */
const LAMP_X = Array.from({ length: 7 }, (_, k) => 2 + k * 8);

/** Halos des réverbères (allumés ; le rendu les module selon l'ambiance). */
export function streetLamps(): Light[] {
  return LAMP_X.map((x) => {
    const p = P(x, 30.1);
    return { x: p[0], y: p[1] - 12, r: 12, color: "#ffe7a0", on: () => true };
  });
}

function drawGround(g: G): void {
  poly(g, [P(-4, -4), P(400, -4), P(400, 400), P(-4, 400)], "#8fcf7a");
  // brins d'herbe hors du bâtiment
  const r = makeRng(21);
  for (let i = -4; i < 90; i++)
    for (let j = -4; j < 60; j++) {
      if (i >= -1 && i < 49 && j >= -1 && j < 27) continue;
      if (r.next() < 0.55) continue;
      const p = P(i + r.next(), j + r.next());
      g.fillStyle = r.next() < 0.5 ? "#a3dc8c" : "#80c46c";
      g.fillRect(Math.round(p[0]), Math.round(p[1]), 2, 1);
    }
  // trottoirs devant et à droite
  poly(g, [P(-4, 26), P(400, 26), P(400, 27.1), P(-4, 27.1)], "#d6d0c4");
  for (let x = -4; x < 120; x++) poly(g, [P(x, 26), P(x, 27.1)], null, "#c2baac");
  poly(g, [P(48, -4), P(49.1, -4), P(49.1, 26), P(48, 26)], "#d6d0c4");
  for (let y = -4; y < 26; y++) poly(g, [P(48, y), P(49.1, y)], null, "#c2baac");
  // routes et marquage
  poly(g, [P(-4, 27.6), P(400, 27.6), P(400, 29.6), P(-4, 29.6)], "#8d8f96");
  for (let x = -4; x < 140; x += 2) poly(g, [P(x, 28.57), P(x + 0.9, 28.57), P(x + 0.9, 28.63), P(x, 28.63)], "#f4f4f4");
  poly(g, [P(49.6, -4), P(51.2, -4), P(51.2, 27.6), P(49.6, 27.6)], "#8d8f96");
  for (let y = -4; y < 27; y += 2) poly(g, [P(50.37, y), P(50.43, y), P(50.43, y + 0.9), P(50.37, y + 0.9)], "#f4f4f4");
  // fleurs en bord de trottoir
  const f = makeRng(8);
  for (let k = 0; k < 120; k++) {
    const p = P(-4 + f.next() * 60, 27.15 + f.next() * 0.35);
    g.fillStyle = f.pick(["#ff6b8a", "#f2c94c", "#ffffff", "#c7b3ff", "#5fbf6b"]);
    g.fillRect(Math.round(p[0]), Math.round(p[1]), 1, 1);
  }
  // sapins derrière le bâtiment
  for (let x = 1; x < 48; x += 2.6) {
    const p = P(x + (Math.floor(x) % 3) * 0.3, -1.1);
    pine(g, Math.round(p[0]), Math.round(p[1]), 62 + Math.floor((x * 13) % 20), "#2f6b3a", "#3f8a4a");
  }
  for (let y = 1.5; y < 20; y += 2.4) {
    const p = P(-1.05, y);
    pine(g, Math.round(p[0]), Math.round(p[1]), 58 + Math.floor((y * 17) % 22), "#2f6b3a", "#3f8a4a");
  }
  // arbres ronds en bordure
  [[-2.5, 24], [-3.2, 21], [-2.4, 18.5], [54, 1], [55, 4], [54.2, 7.5], [56, 10], [55.2, 14]].forEach(([u, v], k) => {
    const p = P(u, v);
    roundTree(g, Math.round(p[0]), Math.round(p[1]), 7 + (k % 3) * 2, "#4f9a52", "#7cc36a");
  });
  for (let x = -2; x < 56; x += 5.5) {
    const p = P(x, 33.2);
    roundTree(g, Math.round(p[0]), Math.round(p[1]), 6 + (Math.floor(x) % 3), "#4f9a52", "#7cc36a");
  }
  // réverbères
  for (const x of LAMP_X) {
    const p = P(x, 30.1);
    g.fillStyle = "#3d3a40";
    g.fillRect(Math.round(p[0]), Math.round(p[1]) - 11, 1, 11);
    g.fillStyle = "#fff3b0";
    g.fillRect(Math.round(p[0]) - 1, Math.round(p[1]) - 13, 3, 2);
  }
  // panneau de direction
  {
    const p = P(52.3, 30.6);
    const X = Math.round(p[0]);
    const Y = Math.round(p[1]);
    g.fillStyle = "#3d3a40";
    g.fillRect(X, Y - 22, 1, 22);
    g.fillStyle = "#e8734a";
    g.fillRect(X + 1, Y - 22, 7, 4);
    g.fillStyle = "#4a8fe8";
    g.fillRect(X + 1, Y - 18, 7, 3);
  }
}

/** Lisière de forêt derrière le terrain (bords gauche et haut). */
function forestEdge(g: G, c1: string, c2: string): void {
  const r: Rng = makeRng(77);
  const tree = (p: Pt) =>
    crown(g, Math.round(p[0]), Math.round(p[1]) - 8 - Math.floor(r.next() * 8), 6 + Math.floor(r.next() * 5), r.next() < 0.5 ? c1 : c2);
  for (let y = 60; y > -8; y -= 1.1) tree(P(-4.7 - r.next() * 0.8, y));
  for (let x = -8; x < 120; x += 1.1) tree(P(x, -4.7 - r.next() * 0.8));
}

/** Fond complet (ciel, astre, Alpes, forêt, pelouse, trottoir, route) en coordonnées canvas. */
export function buildBackground(mode: Mode, cw: number, ch: number, offX: number, offY: number): HTMLCanvasElement {
  const c = makeCanvas(cw, ch);
  const g = ctx2d(c);
  const f = FAR[mode];
  const gr = g.createLinearGradient(0, 0, 0, offY + 260);
  gr.addColorStop(0, SKYG[mode][0]);
  gr.addColorStop(1, SKYG[mode][1]);
  g.fillStyle = gr;
  g.fillRect(0, 0, cw, ch);
  if (mode === "nuit") {
    const r = makeRng(99);
    for (let i = 0; i < 140; i++) {
      const x = Math.floor(r.next() * cw);
      const y = Math.floor(r.next() * (offY + 200));
      g.fillStyle = r.next() < 0.3 ? "#ffffff" : "#9fb0e8";
      g.fillRect(x, y, 1, 1);
    }
    moon(g, offX + 110, offY + 40);
  } else {
    sun(g, mode === "matin" ? offX + 90 : mode === "soir" ? offX + 880 : offX + 870, mode === "jour" ? offY + 24 : offY + 150, mode);
  }
  softRidge(g, cw, ch, offY + 205, 95, f.m2, f.snow, 31);
  softRidge(g, cw, ch, offY + 245, 70, f.m1, f.snow, 57);
  g.save();
  g.translate(offX, offY);
  forestEdge(g, f.f1, f.f2);
  drawGround(g);
  g.restore();
  return c;
}

const CLOUDS: [x: number, y: number, s: number][] = [
  [80, 30, 1],
  [420, 12, 0.8],
  [760, 46, 1.1],
  [1100, 20, 0.9],
];

/** Nuages lents (pas la nuit), dérivant avec le temps t en secondes ; coordonnées canvas. */
export function drawClouds(g: G, mode: Mode, cw: number, offY: number, t: number): void {
  if (mode === "nuit") return;
  const c = mode === "soir" ? ["#f3c9b8", "#e3aeb0"] : mode === "matin" ? ["#fff6ec", "#f5dfd2"] : ["#ffffff", "#e6f1f9"];
  for (const [bx, by, s] of CLOUDS) {
    const x = Math.round(((bx + t * 1.2 * s) % (cw + 160)) - 80);
    const y = Math.round(by + offY - 20);
    const w = Math.round(44 * s);
    const h = Math.round(10 * s);
    g.fillStyle = c[1];
    rr(g, x, y + 3, w, h, 3);
    g.fillStyle = c[0];
    rr(g, x + 4, y, w - 10, h - 1, 3);
    rr(g, x + Math.round(w * 0.3), y - 5, Math.round(w * 0.35), 9, 3);
  }
}
