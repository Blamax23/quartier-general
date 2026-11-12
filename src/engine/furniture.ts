import type { BoardKind } from "@/data/props";
import type { Facing } from "@/data/rooms";
import { glyph } from "./font";
import { P, up } from "./iso";
import { FL, FR, bx, fr, poly, shade, type Face } from "./pixel";
import { makeItem, type Rng, type Sprite } from "./sprites";

type G = CanvasRenderingContext2D;

/* ---------- Petites primitives ---------- */

/** Quadrilatère plat (x0,y0)–(x1,y1) surélevé de z px. */
export function tq(
  g: G,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z: number,
  c: string,
  s?: string,
): void {
  poly(g, [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)].map((p) => up(p, z)), c, s);
}

/** Texte 3×5 posé sur une face verticale (colonne i, hauteur j du bas du texte). */
export function ftx(g: G, F: Face, i: number, j: number, str: string, c: string): number {
  let cx = i;
  for (const ch of str.toUpperCase()) {
    const gl = glyph(ch);
    if (gl) for (const [a, b] of gl) fr(g, F, cx + a, j + 4 - b, 1, 1, c);
    cx += 4;
  }
  return cx - i;
}

/** Point entier projeté d'une position au sol relevée de z px. */
export function pt(x: number, y: number, z = 0): [number, number] {
  const p = up(P(x, y), z);
  return [Math.round(p[0]), Math.round(p[1])];
}

export function px(g: G, c: string, x: number, y: number, w: number, h: number): void {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
}

/* ---------- Mobilier paramétrique ---------- */

const LEAVES: [number, number, number, number][] = [
  [-6, -6, 5, 4], [1, -7, 6, 4], [-3, -10, 6, 5], [-8, -2, 5, 3], [3, -3, 5, 3],
  [-1, -14, 4, 4], [-5, -12, 3, 3], [3, -11, 3, 3], [-2, -4, 4, 3],
];

export function plant(x: number, y: number, kind: "tall" | "small" | "cactus"): Sprite[] {
  const tall = kind === "tall";
  const potH = tall ? 8 : 6;
  return makeItem({
    x, y, w: 0.6, d: 0.6, h: tall ? 38 : 22,
    draw: (g) => {
      bx(g, x + 0.12, y + 0.12, 0.36, 0.36, potH, 0, kind === "cactus" ? "#c97b4a" : "#e9e4da");
      const [X0, Y0] = pt(x + 0.3, y + 0.3, potH);
      if (kind === "cactus") {
        px(g, "#2f7a3e", X0 - 2, Y0 - 12, 4, 12);
        g.fillRect(X0 - 5, Y0 - 9, 2, 5);
        g.fillRect(X0 + 3, Y0 - 8, 2, 4);
        px(g, "#5fb36b", X0 - 1, Y0 - 11, 1, 10);
        px(g, "#ff7ad9", X0 - 1, Y0 - 13, 2, 1);
        return;
      }
      if (tall) px(g, "#6b4a2e", X0, Y0 - 14, 1, 14);
      const top = tall ? Y0 - 14 : Y0;
      for (const [a, b, w, h] of LEAVES) px(g, "#1f5a2e", X0 + a - 1, top + b - 1, w + 2, h + 2);
      LEAVES.forEach(([a, b, w, h], i) => {
        px(g, i % 3 ? "#3f9a52" : "#5fbf6b", X0 + a, top + b, w, h);
        px(g, "#8fdf8f", X0 + a, top + b, Math.max(1, w - 3), 1);
      });
    },
  });
}

const BOOKS = ["#c0392b", "#2f6fd6", "#f2c94c", "#62b37c", "#e8734a", "#8b6cf0", "#f4f4f4"];

export function shelf(x: number, y: number, w: number, d: number, h: number, along: "x" | "y", c = "#8a5a3b"): Sprite[] {
  return makeItem({
    x, y, w, d, h,
    draw: (g, _f, r) => {
      bx(g, x, y, w, d, h, 0, c);
      const F = along === "x" ? FL(x, y + d, w, 0) : FR(x + w, y, d, 0);
      for (let j = 3; j < h - 2; j += 8) {
        fr(g, F, 1, j - 1, F.len - 2, 1, shade(c, 0.55));
        let i = 2;
        while (i < F.len - 3) {
          const bw = 1 + Math.floor(r.next() * 2);
          const bh = 4 + Math.floor(r.next() * 3);
          fr(g, F, i, j, bw, Math.min(bh, 6), r.pick(BOOKS));
          i += bw + (r.next() < 0.2 ? 2 : 0);
        }
      }
    },
  });
}

export function cabinet(x: number, y: number, w: number, d: number, h: number, c: string, along: "x" | "y" = "x"): Sprite[] {
  return makeItem({
    x, y, w, d, h,
    draw: (g) => {
      bx(g, x, y, w, d, h, 0, c);
      const F = along === "x" ? FL(x, y + d, w, 0) : FR(x + w, y, d, 0);
      for (let j = 4; j < h; j += 6) {
        fr(g, F, 1, j, F.len - 2, 1, shade(c, 0.6));
        fr(g, F, Math.floor(F.len / 2) - 1, j - 3, 3, 1, "#d8d8d8");
      }
    },
  });
}

const STICKY = ["#f2c94c", "#ff9fb6", "#9be38f", "#7fd0ff"];
const MOOD = ["#b06cf0", "#ef6f9a", "#f2c94c", "#62b37c", "#4a8fe8", "#e8734a"];
const SWATCH = ["#e05a4f", "#e8734a", "#f2c94c", "#62b37c", "#3fbfdc", "#4a8fe8", "#8b6cf0", "#e85a9a"];

/** Titres en français des tableaux qui en portent un (centrés sur le panneau). */
export const BOARD_TITLES: Partial<Record<BoardKind, string>> = { bugs: "BOGUES", news: "INFOS" };

/** Colonne de départ pour centrer un titre 3×5 sur une face de longueur L. */
export function titleCol(L: number, str: string): number {
  return Math.max(1, Math.floor((L - ([...str].length * 4 - 1)) / 2));
}

/** Tableau sur pieds, face visible vers l'avant (le long de x) ou la droite (le long de y). */
export function board(x: number, y: number, w: number, h: number, kind: BoardKind, along: "x" | "y" = "x"): Sprite[] {
  const W2 = along === "x" ? w : 0.12;
  const D2 = along === "x" ? 0.12 : w;
  return makeItem({
    x, y, w: W2, d: D2, h: h + 10,
    draw: (g, _f, r) => {
      if (along === "x") {
        bx(g, x + 0.1, y + 0.03, 0.06, 0.06, 10, 0, "#7d8590");
        bx(g, x + w - 0.16, y + 0.03, 0.06, 0.06, 10, 0, "#7d8590");
      } else {
        bx(g, x + 0.03, y + 0.1, 0.06, 0.06, 10, 0, "#7d8590");
        bx(g, x + 0.03, y + w - 0.16, 0.06, 0.06, 10, 0, "#7d8590");
      }
      bx(g, x, y, W2, D2, h, 10, "#9aa3ad");
      const F = along === "x" ? FL(x, y + D2, w, 10) : FR(x + W2, y, w, 10);
      const L = F.len;
      fr(g, F, 1, 1, L - 2, h - 2, kind === "map" ? "#cfe8b8" : kind === "cork" ? "#c49a6c" : "#fbfbf8");
      boardArt(g, F, L, h, kind, r);
    },
  });
}

function boardArt(g: G, F: Face, L: number, h: number, kind: BoardKind, r: Rng): void {
  switch (kind) {
    case "arch":
      fr(g, F, 3, h - 7, 6, 4, "#5b8def");
      fr(g, F, L - 10, h - 7, 6, 4, "#62b37c");
      fr(g, F, Math.floor(L / 2) - 3, 3, 6, 4, "#e85a9a");
      fr(g, F, 9, h - 5, L - 19, 1, "#333333");
      fr(g, F, Math.floor(L / 2), 7, 1, h - 13, "#333333");
      ftx(g, F, 3, h - 12, "API", "#2f3b48");
      break;
    case "kanban": {
      const cw = Math.floor(L / 3);
      for (let c = 0; c < 3; c++) {
        fr(g, F, 2 + c * cw, h - 4, cw - 2, 1, "#2f3b48");
        for (let k = 0; k < 3; k++)
          if (r.next() < 0.8) fr(g, F, 3 + c * cw + (k % 2) * 3, h - 8 - k * 4, 3, 3, r.pick(STICKY));
      }
      break;
    }
    case "bugs":
      ftx(g, F, titleCol(L, BOARD_TITLES.bugs!), h - 7, BOARD_TITLES.bugs!, "#c0392b");
      for (let k = 0; k < 6; k++)
        fr(g, F, 3 + (k % 3) * 5, h - 14 - Math.floor(k / 3) * 5, 4, 4, k === 4 ? "#9be38f" : "#ff6b6b");
      break;
    case "pilots":
      ftx(g, F, 2, h - 7, "PILOTES", "#c0392b");
      for (let k = 0; k < 4; k++) {
        fr(g, F, 3, h - 11 - k * 3, L - 12, 1, "#7d8696");
        fr(g, F, L - 7, h - 11 - k * 3, 2, 2, k < 2 ? "#5bb85b" : "#e0e0e0");
      }
      break;
    case "map": {
      let x = 3;
      let y = 4;
      for (let k = 0; k < L - 6; k++) {
        fr(g, F, x, y, 1, 1, "#e05a4f");
        x++;
        y = Math.max(2, Math.min(h - 3, y + Math.round(Math.sin(k * 0.7))));
      }
      fr(g, F, 3, 4, 2, 2, "#1d1d1f");
      fr(g, F, L - 5, y, 2, 2, "#f2c94c");
      fr(g, F, 8, h - 5, 4, 2, "#4a8fe8");
      break;
    }
    case "mood": {
      const cw = Math.floor((L - 3) / 4);
      const ch = Math.floor((h - 4) / 2);
      for (let k = 0; k < 8; k++) fr(g, F, 2 + (k % 4) * cw, 3 + Math.floor(k / 4) * ch, cw - 1, ch - 1, r.pick(MOOD));
      break;
    }
    case "chart":
      for (let k = 0; k < 5; k++) fr(g, F, 3 + k * 3, 2, 2, 2 + k * 2, k === 4 ? "#5bb85b" : "#9be38f");
      fr(g, F, 2, h - 4, L - 4, 1, "#2f3b48");
      ftx(g, F, 3, h - 9, "+18%", "#2e7d32");
      break;
    case "cork":
      for (let k = 0; k < 6; k++)
        fr(g, F, 2 + Math.floor(r.next() * (L - 6)), 2 + Math.floor(r.next() * (h - 7)), 3 + Math.floor(r.next() * 2), 3,
          r.pick(["#ffffff", "#f2c94c", "#ff9fb6", "#9be38f"]));
      break;
    case "swatch": {
      const sw = Math.floor((L - 4) / 8);
      SWATCH.forEach((c, k) => fr(g, F, 2 + k * sw, 3, Math.max(1, sw - 1), h - 6, c));
      break;
    }
    case "news":
      fr(g, F, 2, h - 5, L - 4, 2, "#c0392b");
      ftx(g, F, titleCol(L, BOARD_TITLES.news!), h - 11, BOARD_TITLES.news!, "#1d1d1f");
      for (let k = 0; k < 2; k++) fr(g, F, 3, 4 + k * 3, L - 6, 1, "#7d8696");
      break;
  }
}

/** Baie de serveurs : deux images de voyants qui clignotent. */
export function rack(x: number, y: number, w: number, d: number, h: number, c: string, frame: () => number): Sprite[] {
  return makeItem({
    x, y, w, d, h, frames: 2, frame,
    draw: (g, f, r) => {
      bx(g, x, y, w, d, h, 0, c);
      [FL(x, y + d, w, 0), FR(x + w, y, d, 0)].forEach((F, q) => {
        for (let j = 3; j < h - 2; j += 4) {
          fr(g, F, 1, j, F.len - 2, 1, "#3a3f4b");
          for (let i = 2; i < F.len - 2; i += 3) {
            const on = (i * 7 + j * 3 + f * 5 + q) % 4 !== 0;
            fr(g, F, i, j + 1, 1, 1, on ? (r.next() < 0.5 ? "#5bd36b" : "#3fbfdc") : "#1a1c22");
          }
        }
      });
    },
  });
}

export function table(x: number, y: number, w: number, d: number, h: number, c: string): Sprite[] {
  return makeItem({
    x, y, w, d, h: h + 1,
    draw: (g) => {
      const lc = shade(c, 0.55);
      for (const [a, b] of [[x + 0.05, y + 0.05], [x + w - 0.15, y + 0.05], [x + 0.05, y + d - 0.15], [x + w - 0.15, y + d - 0.15]])
        bx(g, a, b, 0.1, 0.1, h - 2, 0, lc);
      bx(g, x, y, w, d, 2, h - 2, c);
    },
  });
}

/** Chaise de bureau tournée vers `f` (dossier derrière l'assise). */
export function chair(x: number, y: number, f: Facing, c: string): Sprite[] {
  const bias = f === "N" || f === "W" ? 0.3 : -0.3;
  return makeItem({
    x: x - 0.4, y: y - 0.4, w: 0.8, d: 0.8, h: 24, whole: true, bias,
    draw: (g) => {
      const [X, Y] = pt(x, y);
      px(g, "#22202a", X - 4, Y - 1, 9, 2);
      g.fillRect(X - 1, Y - 6, 2, 5);
      const back = () => {
        if (f === "N") bx(g, x - 0.28, y + 0.2, 0.56, 0.1, 11, 8, c);
        if (f === "S") bx(g, x - 0.28, y - 0.32, 0.56, 0.1, 11, 8, c);
        if (f === "W") bx(g, x + 0.2, y - 0.28, 0.1, 0.56, 11, 8, c);
        if (f === "E") bx(g, x - 0.32, y - 0.28, 0.1, 0.56, 11, 8, c);
      };
      if (f === "S" || f === "E") back();
      bx(g, x - 0.28, y - 0.28, 0.56, 0.56, 2, 6, shade(c, 1.25));
      if (f === "N" || f === "W") back();
    },
  });
}
