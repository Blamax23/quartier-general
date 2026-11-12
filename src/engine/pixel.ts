import { HW, P, up, type Pt } from "./iso";

/** Sous-ensemble du contexte 2D utilisé par le moteur (permet un faux contexte en test). */
export type Ctx = Pick<
  CanvasRenderingContext2D,
  | "fillStyle"
  | "strokeStyle"
  | "lineWidth"
  | "fillRect"
  | "beginPath"
  | "moveTo"
  | "lineTo"
  | "closePath"
  | "fill"
  | "stroke"
>;

/** Multiplie chaque canal d'une couleur #rrggbb par f (borné à 0..255). */
export function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  return (
    "#" +
    [(n >> 16) & 255, (n >> 8) & 255, n & 255]
      .map((v) =>
        Math.max(0, Math.min(255, Math.round(v * f)))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

const INSETS: Record<number, number[]> = {
  1: [1],
  2: [2, 1],
  3: [3, 1, 1],
  4: [4, 2, 1, 1],
};

/** Rectangle à coins arrondis en pixels ; mode 't' = haut seul, 'b' = bas seul. */
export function rr(
  g: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  mode?: "t" | "b",
): void {
  if (!r || w < 3 || h < 3) {
    g.fillRect(x, y, w, h);
    return;
  }
  const ins = INSETS[Math.min(4, r)];
  let y0 = y;
  let y1 = y + h;
  if (mode !== "b") {
    for (let k = 0; k < ins.length && k < h; k++)
      g.fillRect(x + ins[k], y + k, Math.max(0, w - 2 * ins[k]), 1);
    y0 = y + ins.length;
  }
  if (mode !== "t") {
    for (let k = 0; k < ins.length && k < h; k++)
      g.fillRect(x + ins[k], y + h - 1 - k, Math.max(0, w - 2 * ins[k]), 1);
    y1 = y + h - ins.length;
  }
  if (y1 > y0) g.fillRect(x, y0, w, y1 - y0);
}

/** Polygone aux sommets calés sur le centre des pixels. */
export function poly(
  g: Ctx,
  pts: Pt[],
  fill?: string | null,
  stroke?: string | null,
): void {
  g.beginPath();
  pts.forEach((q, i) => {
    const a = Math.round(q[0]) + 0.5;
    const b = Math.round(q[1]) + 0.5;
    if (i) g.lineTo(a, b);
    else g.moveTo(a, b);
  });
  g.closePath();
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = 1;
    g.stroke();
  }
}

export interface BoxOpt {
  t?: string;
  l?: string;
  r?: string;
  /** Contour ; null ou '' pour aucun. */
  ol?: string | null;
}

/** Boîte isométrique : emprise (x,y,w,d) en cases, hauteur h px, surélevée de z px. */
export function bx(
  g: Ctx,
  x: number,
  y: number,
  w: number,
  d: number,
  h: number,
  z: number,
  color: string,
  opt: BoxOpt = {},
): void {
  const t = [P(x, y), P(x + w, y), P(x + w, y + d), P(x, y + d)].map((p) =>
    up(p, h + z),
  );
  const b = [P(x, y + d), P(x + w, y + d), P(x + w, y)].map((p) => up(p, z));
  const ol = opt.ol === undefined ? shade(color, 0.5) : opt.ol;
  poly(g, [b[0], b[1], t[2], t[3]], opt.l ?? shade(color, 0.84), ol);
  poly(g, [b[1], b[2], t[1], t[2]], opt.r ?? shade(color, 0.68), ol);
  poly(g, t, opt.t ?? color, ol);
}

/** Face verticale d'une boîte : origine entière, pente s (±1 px tous les 2 px), longueur en px. */
export interface Face {
  X: number;
  Y: number;
  s: 1 | -1;
  len: number;
}

/** Face le long de x, à y constant (côté gauche/avant). */
export function FL(x: number, y: number, w: number, z: number): Face {
  const p = P(x, y);
  return {
    X: Math.round(p[0]),
    Y: Math.round(p[1] - z),
    s: 1,
    len: Math.round(w * HW),
  };
}

/** Face le long de y, à x constant (côté droit). */
export function FR(x: number, y: number, d: number, z: number): Face {
  const p = P(x, y + d);
  return {
    X: Math.round(p[0]),
    Y: Math.round(p[1] - z),
    s: -1,
    len: Math.round(d * HW),
  };
}

/** Remplit un rectangle en coordonnées locales de face (i,j = colonne/hauteur, w×h). */
export function fr(
  g: Ctx,
  F: Face,
  i: number,
  j: number,
  w: number,
  h: number,
  c: string,
): void {
  g.fillStyle = c;
  for (let u = i; u < i + w; u++) {
    const by = F.Y + F.s * Math.floor(u / 2);
    g.fillRect(F.X + u, by - j - h + 1, 1, h);
  }
}
