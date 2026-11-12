import type { Accessory, ScreenKind } from "@/data/agents";
import { pt, px, tq } from "./furniture";
import { bx, fr, type Face } from "./pixel";
import type { Rng } from "./sprites";

type G = CanvasRenderingContext2D;

/* ---------- Écrans ---------- */

const SCR: Record<ScreenKind, string> = {
  code: "#0f1b2d",
  video: "#1b1b24",
  grid: "#20222a",
  crm: "#f4f6fa",
  sheet: "#ffffff",
  social: "#fff0f6",
  chart: "#0f2416",
  design: "#ffffff",
  ai: "#140f26",
  game: "#2b5fb5",
  tests: "#11161f",
  news: "#ffffff",
  cal: "#ffffff",
  map: "#cfe8b8",
};

/** Contenu d'un écran (face de longueur len, 11 px de haut) selon le pôle. */
export function screenArt(g: G, F: Face, len: number, kind: ScreenKind, on: boolean, r: Rng): void {
  const W = len - 2;
  fr(g, F, 0, 0, len, 11, "#1a1c22");
  if (!on) {
    fr(g, F, 1, 1, W, 9, "#232834");
    fr(g, F, W - 1, 7, 1, 2, "#3a4252");
    return;
  }
  fr(g, F, 1, 1, W, 9, SCR[kind]);
  const rw = (k: number) => Math.floor(r.next() * k);
  switch (kind) {
    case "code":
      for (let j = 0; j < 4; j++)
        fr(g, F, 2 + (j % 2), 8 - j * 2, 2 + rw(W - 4), 1, r.pick(["#7fd0ff", "#f2c94c", "#e85a9a", "#9be38f"]));
      break;
    case "video":
      fr(g, F, 2, 5, W - 2, 4, "#4a6b8a");
      fr(g, F, 3, 6, 3, 2, "#e8734a");
      fr(g, F, 2, 2, W - 2, 1, "#f2b544");
      fr(g, F, 2, 3, Math.max(2, W - 5), 1, "#62b37c");
      break;
    case "grid":
      for (let a = 0; a < 3; a++)
        for (let b = 0; b < 2; b++)
          fr(g, F, 2 + a * 3, 3 + b * 3, 2, 2, r.pick(["#e8734a", "#62b37c", "#4a8fe8", "#f2c94c"]));
      break;
    case "crm":
    case "news":
      fr(g, F, 2, 8, W - 2, 1, kind === "news" ? "#c0392b" : "#e05a4f");
      for (let j = 0; j < 3; j++) fr(g, F, 2, 6 - j * 2, 2 + rw(W - 4), 1, "#7d8696");
      break;
    case "sheet":
      for (let a = 0; a < W; a += 3) fr(g, F, 1 + a, 1, 1, 9, "#cfd8e3");
      for (let b = 2; b < 10; b += 2) fr(g, F, 1, b, W, 1, "#cfd8e3");
      fr(g, F, 2, 7, 2, 1, "#5bb85b");
      fr(g, F, 5, 5, 2, 1, "#5bb85b");
      break;
    case "chart":
      for (let a = 0; a < 4; a++) fr(g, F, 2 + a * 2, 2, 1, Math.floor(2 + a * 1.5), "#9be38f");
      fr(g, F, 2, 8, W - 2, 1, "#5bb85b");
      break;
    case "design":
      fr(g, F, 2, 3, 3, 3, "#e85a9a");
      fr(g, F, 5, 5, 3, 3, "#4a8fe8");
      fr(g, F, 3, 7, 2, 2, "#f2c94c");
      break;
    case "ai":
      for (let a = 0; a < W - 1; a++) fr(g, F, 2 + a, 4 + Math.round(Math.sin(a * 1.3) * 2), 1, 1, "#c7b3ff");
      fr(g, F, 3, 8, 1, 1, "#ff7ad9");
      fr(g, F, 6, 7, 1, 1, "#7fd0ff");
      break;
    case "game":
      fr(g, F, 1, 1, W, 3, "#62b37c");
      fr(g, F, 4, 4, 2, 2, "#e05a4f");
      fr(g, F, 7, 6, 2, 1, "#f2c94c");
      fr(g, F, 2, 7, 1, 1, "#ffffff");
      break;
    case "tests":
      for (let j = 0; j < 4; j++) {
        fr(g, F, 2, 8 - j * 2, 1, 1, j === 2 ? "#ff4d4d" : "#5bd36b");
        fr(g, F, 4, 8 - j * 2, 3 + rw(3), 1, "#8fa3c0");
      }
      break;
    case "social":
      fr(g, F, 3, 2, 4, 7, "#ef6f9a");
      fr(g, F, 4, 4, 2, 3, "#ffffff");
      fr(g, F, W - 2, 6, 2, 2, "#ff4d4d");
      break;
    case "cal":
      for (let a = 0; a < W; a += 2)
        for (let b = 2; b < 9; b += 2) fr(g, F, 1 + a, b, 1, 1, (a + b) % 5 === 0 ? "#e8734a" : "#cfd8e3");
      fr(g, F, 1, 9, W, 1, "#e8734a");
      break;
    case "map":
      fr(g, F, 2, 3, 1, 1, "#e05a4f");
      fr(g, F, 3, 4, 2, 1, "#e05a4f");
      fr(g, F, 5, 5, 1, 2, "#e05a4f");
      fr(g, F, 6, 7, 2, 1, "#e05a4f");
      fr(g, F, 1, 1, 3, 1, "#4a8fe8");
      break;
  }
}

/* ---------- Accessoires de bureau ---------- */

/** Dessine un accessoire posé sur un plateau (hauteur 9 px). */
export function accessory(g: G, k: Accessory, x: number, y: number): void {
  const z = 9;
  switch (k) {
    case "coffee":
      bx(g, x, y, 0.14, 0.14, 3, z, "#ffffff");
      tq(g, x + 0.02, y + 0.02, x + 0.12, y + 0.12, z + 3, "#6b3e1f");
      break;
    case "papers":
      tq(g, x, y, x + 0.35, y + 0.25, z + 0.5, "#ffffff", "#b8b8b8");
      tq(g, x + 0.04, y + 0.04, x + 0.39, y + 0.29, z + 1, "#f4f4f4", "#b8b8b8");
      break;
    case "plant": {
      bx(g, x, y, 0.16, 0.16, 3, z, "#e9e4da");
      const [X, Y] = pt(x + 0.08, y + 0.08, z + 3);
      px(g, "#3f9a52", X - 3, Y - 4, 6, 4);
      px(g, "#8fdf8f", X - 1, Y - 5, 2, 1);
      break;
    }
    case "trophy": {
      bx(g, x, y, 0.16, 0.16, 2, z, "#5a3d2b");
      const [X, Y] = pt(x + 0.08, y + 0.08, z + 2);
      px(g, "#f2c94c", X - 2, Y - 6, 5, 4);
      g.fillRect(X, Y - 2, 1, 2);
      px(g, "#fff3b0", X - 1, Y - 6, 1, 2);
      break;
    }
    case "lamp": {
      bx(g, x, y, 0.14, 0.14, 1, z, "#2a2a33");
      const [X, Y] = pt(x + 0.07, y + 0.07, z + 1);
      px(g, "#2a2a33", X, Y - 8, 1, 8);
      px(g, "#f2c94c", X - 2, Y - 10, 5, 2);
      break;
    }
    case "phone":
      tq(g, x, y, x + 0.12, y + 0.22, z + 0.5, "#1d1d1f");
      break;
    case "calc":
      bx(g, x, y, 0.2, 0.26, 1, z, "#3a3d46");
      tq(g, x + 0.03, y + 0.03, x + 0.17, y + 0.09, z + 1, "#9be38f");
      break;
    case "sd":
      for (let i = 0; i < 3; i++) bx(g, x + i * 0.07, y, 0.06, 0.08, 1, z + i * 0.5, "#2f6fd6");
      break;
    case "cam":
      bx(g, x, y, 0.22, 0.14, 4, z, "#1d1d1f");
      bx(g, x + 0.22, y + 0.03, 0.08, 0.08, 2, z + 1, "#3a3d46");
      break;
    case "tablet":
      tq(g, x, y, x + 0.32, y + 0.22, z + 0.5, "#2a2a33");
      tq(g, x + 0.03, y + 0.03, x + 0.29, y + 0.19, z + 1, "#ffd1e6");
      break;
    case "figure": {
      const [X, Y] = pt(x + 0.05, y + 0.05, z);
      px(g, "#e05a4f", X - 1, Y - 5, 3, 5);
      px(g, "#f1c7a3", X - 1, Y - 7, 3, 2);
      break;
    }
    case "duck": {
      const [X, Y] = pt(x + 0.05, y + 0.05, z);
      px(g, "#b8901a", X - 3, Y - 5, 7, 5);
      px(g, "#f7d63a", X - 2, Y - 4, 5, 3);
      g.fillRect(X, Y - 7, 3, 3);
      px(g, "#f08a24", X + 3, Y - 6, 2, 1);
      px(g, "#1d1d1f", X + 1, Y - 6, 1, 1);
      break;
    }
    case "pad": {
      tq(g, x, y, x + 0.26, y + 0.16, z + 0.5, "#2a2a33");
      const [X, Y] = pt(x + 0.13, y + 0.08, z + 1);
      px(g, "#e05a4f", X + 1, Y - 1, 1, 1);
      break;
    }
    case "spk":
    case "spk2":
      bx(g, x, y, 0.16, 0.16, 6, z, "#1d1d1f");
      break;
  }
}
