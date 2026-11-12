import { ROOMS, type Room } from "@/data/rooms";
import { ftx, tq } from "./furniture";
import { P, SCENE_H, SCENE_W, WALL, up } from "./iso";
import { FL, FR, fr, poly, rr, shade, type Face } from "./pixel";
import { ctx2d, makeCanvas, makeRng, type Rng } from "./sprites";
import type { Mode } from "./world";

/** Teinte appliquée au sol et au bâtiment, intensité des halos, ciel vu par les fenêtres. */
export const AMBIANCE: Record<Mode, { tint: string; op: number; light: number; sky: [string, string, string]; stars: boolean }> = {
  matin: { tint: "#ffc98a", op: 0.16, light: 0.25, sky: ["#a9d3f0", "#ffd9a8", "#ffb08a"], stars: false },
  jour: { tint: "#ffffff", op: 0, light: 0, sky: ["#8ccaf7", "#a3d8ff", "#c4e8ff"], stars: false },
  soir: { tint: "#ff8a55", op: 0.26, light: 0.7, sky: ["#5a3f8a", "#e86a6a", "#ff9a5a"], stars: false },
  nuit: { tint: "#1a2350", op: 0.58, light: 1, sky: ["#0c1030", "#141a44", "#1f2656"], stars: true },
};

function roomAt(x: number, y: number): Room | undefined {
  return ROOMS.find((r) => x >= r.rect[0] && x < r.rect[0] + r.rect[2] && y >= r.rect[1] && y < r.rect[1] + r.rect[3]);
}

function floorColor(r: Room | undefined, i: number, j: number): string {
  if (!r) return (i + j) % 2 ? "#d3cdc2" : "#c9c2b6";
  const f = r.floor;
  const c = f.color ?? "#cccccc";
  switch (f.kind) {
    case "carpet":
      return (i + j) % 2 ? c : shade(c, 0.96);
    case "wood":
      return shade(c, (i * 7 + j * 3) % 3 === 0 ? 0.94 : 1);
    case "check":
      return (i + j) % 2 ? c : (f.color2 ?? "#3a3a40");
    case "tile":
      return (i + j) % 2 ? c : shade(c, 0.95);
    case "asphalt":
      return (i * 13 + j * 7) % 5 === 0 ? "#4f5157" : "#4a4c52";
  }
}

type G = CanvasRenderingContext2D;

function floor(g: G): void {
  // dalle sous le bâtiment
  poly(g, [P(0, 26), P(48, 26), up(P(48, 26), -9), up(P(0, 26), -9)], "#5a4f63", "#2b2233");
  poly(g, [P(48, 0), P(48, 26), up(P(48, 26), -9), up(P(48, 0), -9)], "#463d50", "#2b2233");
  for (let i = 0; i < 48; i++)
    for (let j = 0; j < 26; j++) {
      const r = roomAt(i + 0.5, j + 0.5);
      const c = floorColor(r, i, j);
      poly(g, [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], c, shade(c, 0.93));
      if (r?.floor.kind === "wood") {
        poly(g, [P(i, j + 0.33), P(i + 1, j + 0.33)], null, shade(c, 0.82));
        poly(g, [P(i, j + 0.66), P(i + 1, j + 0.66)], null, shade(c, 0.82));
      }
    }
  // demi-cases des salles aux bords non entiers
  for (const r of ROOMS) {
    const [x, y, w, h] = r.rect;
    if (!(x % 1 || y % 1 || w % 1 || h % 1)) continue;
    for (let i = Math.floor(x); i < Math.ceil(x + w); i++)
      for (let j = Math.floor(y); j < Math.ceil(y + h); j++) {
        const x0 = Math.max(x, i);
        const x1 = Math.min(x + w, i + 1);
        const y0 = Math.max(y, j);
        const y1 = Math.min(y + h, j + 1);
        if (x1 > x0 && y1 > y0) {
          const c = floorColor(r, i, j);
          poly(g, [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], c, shade(c, 0.93));
        }
      }
  }
  // marquages du parking
  for (let k = 0; k < 6; k++) {
    const xx = 2.5 + k * 1.6;
    if (xx > 10.5) break;
    poly(g, [P(xx, 23.2), P(xx + 0.08, 23.2), P(xx + 0.08, 25), P(xx, 25)], "#f4f4f4");
  }
  poly(g, [P(11.2, 22.5), P(16.8, 22.5), P(16.8, 22.58), P(11.2, 22.58)], "#f2c94c");
  // tapis
  const rug = (x: number, y: number, w: number, d: number, c: string, b: string) => {
    tq(g, x, y, x + w, y + d, 0, b);
    tq(g, x + 0.15, y + 0.15, x + w - 0.15, y + d - 0.15, 0, c);
  };
  rug(2.0, 3.9, 3.0, 1.2, "#7a2f2a", "#c99a3a");
  rug(42, 3.9, 3.2, 1.3, "#1f2a44", "#f2c94c");
  rug(25.2, 16.8, 3.0, 2.0, "#c0604b", "#f3e9d2");
  rug(1.6, 18.0, 3.0, 1.4, "#2b2440", "#e8734a");
  rug(31.6, 18.4, 1.6, 1.2, "#f2c94c", "#e05a4f");
}

const wallColor = (x: number) => (x < 18 ? "#f3dcc6" : x < 30 ? "#efe6d6" : "#d9e4f1");

function backWalls(g: G): void {
  for (let x = 0; x < 48; x++) {
    const c = wallColor(x + 0.5);
    poly(g, [P(x, 0), P(x + 1, 0), up(P(x + 1, 0), WALL), up(P(x, 0), WALL)], c);
    const F = FL(x, 0, 1, 0);
    fr(g, F, 0, 0, 12, 4, shade(c, 0.75));
    fr(g, F, 0, 4, 12, 1, shade(c, 0.6));
  }
  for (let y = 0; y < 26; y++) {
    const c = shade(wallColor(1), 0.9);
    poly(g, [P(0, y + 1), P(0, y), up(P(0, y), WALL), up(P(0, y + 1), WALL)], c);
    const F = FR(0, y, 1, 0);
    fr(g, F, 0, 0, 12, 4, shade(c, 0.75));
    fr(g, F, 0, 4, 12, 1, shade(c, 0.6));
  }
  poly(g, [up(P(0, 0), WALL), up(P(48, 0), WALL), up(P(48, -0.3), WALL), up(P(0, -0.3), WALL)], "#8f8577", "#5d5548");
  poly(g, [up(P(0, 0), WALL), up(P(0, 26), WALL), up(P(-0.3, 26), WALL), up(P(-0.3, 0), WALL)], "#7d7468", "#5d5548");
  poly(g, [up(P(0, 0), WALL), P(0, 0)], null, "#5d5548");
}

function windowAt(g: G, F: Face, w: number, mode: Mode, r: Rng): void {
  const md = AMBIANCE[mode];
  fr(g, F, -1, 15, w + 2, 33, "#f8f8f8");
  for (let j = 0; j < 29; j++) fr(g, F, 0, 17 + j, w, 1, md.sky[j < 10 ? 2 : j < 20 ? 1 : 0]);
  if (md.stars)
    for (let k = 0; k < 4; k++)
      fr(g, F, 1 + Math.floor(r.next() * (w - 2)), 20 + Math.floor(r.next() * 24), 1, 1, "#ffffff");
  fr(g, F, Math.floor(w / 2), 17, 1, 29, "#f8f8f8");
  fr(g, F, 0, 30, w, 1, "#f8f8f8");
  fr(g, F, -2, 14, w + 4, 2, "#d8d2c6");
}

const BACK_WINDOWS = [1.5, 4.5, 13.5, 16.2, 19.8, 27.2, 31.2, 36.5, 40, 43.5];
const LEFT_WINDOWS = [3, 7.5, 12, 16.5];
/** Porte de garage sur le mur de gauche, devant le parking. */
const GARAGE = { y: 21.8, len: 3 };

function wallArt(g: G): void {
  // porte de garage (fermée)
  {
    const F = FR(0, GARAGE.y, GARAGE.len, 0);
    fr(g, F, 0, 0, F.len, 32, "#7d8590");
    for (let j = 2; j < 32; j += 3) fr(g, F, 1, j, F.len - 2, 1, "#5d646e");
    fr(g, F, 0, 32, F.len, 2, "#f2c94c");
    for (let i = 0; i < F.len; i += 4) fr(g, F, i, 32, 2, 2, "#1d1d1f");
  }
  // affiche « ADRILLE RALLYE » avec la voiture n°27
  {
    const F = FL(7.2, 0, 5.6, 0);
    fr(g, F, 0, 14, F.len, 30, "#1d1d1f");
    fr(g, F, 2, 16, F.len - 4, 26, "#e8734a");
    fr(g, F, 2, 16, F.len - 4, 8, "#c0392b");
    ftx(g, F, 6, 33, "ADRILLE RALLYE", "#ffffff");
    fr(g, F, 14, 22, 22, 6, "#f4f4f4");
    fr(g, F, 16, 20, 12, 3, "#f4f4f4");
    fr(g, F, 18, 21, 6, 1, "#7fd0ff");
    fr(g, F, 16, 21, 3, 2, "#1d1d1f");
    fr(g, F, 31, 21, 3, 2, "#1d1d1f");
    fr(g, F, 26, 24, 4, 2, "#2f6fd6");
    ftx(g, F, 25, 23, "27", "#1d1d1f");
    for (let i = 4; i < F.len - 4; i += 2) fr(g, F, i, 17, 1, 1, i % 4 ? "#1d1d1f" : "#ffffff");
  }
  // « ON LIVRE ! » côté dev
  {
    const F = FL(33.4, 0, 3, 0);
    fr(g, F, 0, 16, F.len, 24, "#0f1b2d");
    fr(g, F, 1, 17, F.len - 2, 22, "#16263f");
    ftx(g, F, 14, 31, "ON", "#7fd0ff");
    ftx(g, F, 5, 24, "LIVRE !", "#f2c94c");
  }
  // cadre « QG »
  {
    const F = FL(46.1, 0, 1.6, 0);
    fr(g, F, 0, 18, F.len, 20, "#c99a3a");
    fr(g, F, 1, 19, F.len - 2, 18, "#fff7e0");
    ftx(g, F, 3, 30, "QG", "#c0392b");
    fr(g, F, 3, 22, F.len - 6, 2, "#62b37c");
  }
  // calendrier mural
  {
    const F = FR(0, 9.8, 2, 0);
    fr(g, F, 0, 16, F.len, 22, "#2f3b48");
    fr(g, F, 1, 17, F.len - 2, 20, "#ffffff");
    for (let a = 0; a < 6; a++)
      for (let b = 0; b < 4; b++) fr(g, F, 2 + a * 3, 19 + b * 4, 2, 3, (a + b) % 4 === 0 ? "#e8734a" : "#d8dee8");
    ftx(g, F, 3, 33, "2026", "#2f3b48");
  }
  // lettrage « QUARTIER » au-dessus des communs
  ftx(g, FL(22.6, 0, 3, 0), 4, 49, "QUARTIER", "#8a7f70");
}

/** Sol, murs du fond, fenêtres (ciel selon l'ambiance), porte de garage, affiches. 960 × 540. */
export function buildStaticLayer(mode: Mode): HTMLCanvasElement {
  const c = makeCanvas(SCENE_W, SCENE_H);
  const g = ctx2d(c);
  const r = makeRng(5);
  floor(g);
  backWalls(g);
  for (const x of BACK_WINDOWS) windowAt(g, FL(x, 0, 2.2, 0), 24, mode, r);
  for (const y of LEFT_WINDOWS) windowAt(g, FR(0, y, 2.2, 0), 24, mode, r);
  wallArt(g);
  return c;
}

/** Horloge murale à l'heure donnée (au-dessus des communs), coordonnées de scène. */
export function drawClock(g: G, d: Date): void {
  const p = up(P(24, 0), 42);
  const X = Math.round(p[0]);
  const Y = Math.round(p[1]);
  g.fillStyle = "#2b2233";
  rr(g, X - 6, Y - 6, 13, 13, 4);
  g.fillStyle = "#ffffff";
  rr(g, X - 5, Y - 5, 11, 11, 3);
  g.fillStyle = "#c0392b";
  g.fillRect(X, Y - 5, 1, 1);
  const hA = (((d.getHours() % 12) + d.getMinutes() / 60) / 12) * Math.PI * 2;
  const mA = (d.getMinutes() / 60) * Math.PI * 2;
  g.fillStyle = "#1d1d1f";
  for (let k = 0; k < 4; k++) g.fillRect(X + Math.round(Math.sin(mA) * k), Y - Math.round(Math.cos(mA) * k), 1, 1);
  for (let k = 0; k < 3; k++) g.fillRect(X + Math.round(Math.sin(hA) * k), Y - Math.round(Math.cos(hA) * k), 1, 1);
}

/** Porte de garage ouverte (la Mégane est sortie), coordonnées de scène. */
export function drawGarageOpen(g: G): void {
  const F = FR(0, GARAGE.y, GARAGE.len, 0);
  fr(g, F, 1, 0, F.len - 2, 29, "#121018");
  fr(g, F, 0, 29, F.len, 3, "#7d8590");
}
