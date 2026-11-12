import type { Ctx } from "./pixel";

/** Police 3×5 : chaque glyphe est une grille de lignes séparées par « / » (1 = pixel allumé). */
const FD: Record<string, string> = {
  A: "010/101/111/101/101",
  B: "110/101/110/101/110",
  C: "011/100/100/100/011",
  D: "110/101/101/101/110",
  E: "111/100/110/100/111",
  F: "111/100/110/100/100",
  G: "011/100/101/101/011",
  H: "101/101/111/101/101",
  I: "111/010/010/010/111",
  J: "001/001/001/101/010",
  K: "101/101/110/101/101",
  L: "100/100/100/100/111",
  M: "101/111/111/101/101",
  N: "110/101/101/101/101",
  O: "010/101/101/101/010",
  P: "110/101/110/100/100",
  Q: "010/101/101/110/011",
  R: "110/101/110/101/101",
  S: "011/100/010/001/110",
  T: "111/010/010/010/010",
  U: "101/101/101/101/111",
  V: "101/101/101/101/010",
  W: "101/101/111/111/101",
  X: "101/101/010/101/101",
  Y: "101/101/010/010/010",
  Z: "111/001/010/100/111",
  "0": "111/101/101/101/111",
  "1": "010/110/010/010/111",
  "2": "110/001/010/100/111",
  "3": "110/001/010/001/110",
  "4": "101/101/111/001/001",
  "5": "111/100/110/001/110",
  "6": "011/100/111/101/111",
  "7": "111/001/010/010/010",
  "8": "111/101/111/101/111",
  "9": "111/101/111/001/110",
  " ": "000/000/000/000/000",
  "·": "000/000/010/000/000",
  ":": "000/010/000/010/000",
  "!": "010/010/010/000/010",
  "?": "110/001/010/000/010",
  "'": "010/010/000/000/000",
  "’": "010/010/000/000/000",
  "-": "000/000/111/000/000",
  ".": "000/000/000/000/010",
  ",": "000/000/000/010/100",
  "/": "001/001/010/100/100",
  "€": "011/110/100/110/011",
  "+": "000/010/111/010/000",
  "%": "101/001/010/100/101",
  ">": "100/010/001/010/100",
  "→": "000/001/111/001/000",
  "<": "001/010/100/010/001",
  "°": "110/110/000/000/000",
  "(": "010/100/100/100/010",
  ")": "010/001/001/001/010",
  "«": "000/101/010/101/000",
  "»": "000/101/010/101/000",
  "&": "010/101/010/101/011",
  "#": "101/111/101/111/101",
  "=": "000/111/000/111/000",
};

/** Lettres accentuées : glyphe de base + pixels supplémentaires (accent en y=-2, cédille en y=5). */
const ACC: Record<string, [string, [number, number][]]> = {
  É: ["E", [[2, -2]]],
  È: ["E", [[0, -2]]],
  Ê: ["E", [[1, -2]]],
  Ë: [
    "E",
    [
      [0, -2],
      [2, -2],
    ],
  ],
  À: ["A", [[0, -2]]],
  Â: ["A", [[1, -2]]],
  Ô: ["O", [[1, -2]]],
  Î: ["I", [[1, -2]]],
  Ï: [
    "I",
    [
      [0, -2],
      [2, -2],
    ],
  ],
  Û: ["U", [[1, -2]]],
  Ù: ["U", [[0, -2]]],
  Ç: ["C", [[1, 5]]],
};

const cache = new Map<string, [number, number][] | null>();

/** Pixels allumés (x,y) du caractère, ou null s'il n'a pas de glyphe. */
export function glyph(ch: string): [number, number][] | null {
  const hit = cache.get(ch);
  if (hit !== undefined) return hit;
  const [base, extra]: [string, [number, number][]] = ACC[ch] ?? [ch, []];
  const rows = FD[base];
  let out: [number, number][] | null = null;
  if (rows) {
    out = [];
    rows.split("/").forEach((row, y) => {
      [...row].forEach((v, x) => {
        if (v === "1") out!.push([x, y]);
      });
    });
    out.push(...extra);
  }
  cache.set(ch, out);
  return out;
}

/** Largeur du texte : 4 px (3 + 1 d'espacement) × échelle par caractère. */
export function textWidth(str: string, scale = 1): number {
  return [...str].length * 4 * scale;
}

/** Dessine le texte en majuscules ; les caractères sans glyphe avancent sans rien tracer. Renvoie la largeur. */
export function drawText(
  g: Ctx,
  x: number,
  y: number,
  str: string,
  color: string,
  scale = 1,
): number {
  g.fillStyle = color;
  let cx = x;
  for (const ch of str.toUpperCase()) {
    const px = glyph(ch);
    if (px)
      for (const [gx, gy] of px)
        g.fillRect(cx + gx * scale, y + gy * scale, scale, scale);
    cx += 4 * scale;
  }
  return cx - x;
}
