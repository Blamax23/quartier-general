import { ftx, tq } from "./furniture";
import { P, up, type Pt } from "./iso";
import { FL, FR, bx, fr, poly, shade } from "./pixel";
import { makeLoose, type Sprite } from "./sprites";

/** Place de parking de la Mégane (cases) : avant vers la porte de garage (x décroissant). */
export const CAR = { x0: 11.4, y0: 22.75, L: 3.6, W: 1.65 } as const;

const ORANGE = "#f07a1e";
const OUTLINE = "#6b3410";
const GLASS = "#2b3a52";

function drawCar(g: CanvasRenderingContext2D): void {
  const { x0, y0, L, W } = CAR;
  const Y = ORANGE;
  const OL = OUTLINE;
  // ombre portée, opaque pour survivre au seuil d'alpha
  tq(g, x0 - 0.1, y0 + 0.12, x0 + L + 0.12, y0 + W + 0.18, 0, "#3c3e44");
  // caisse (assez haute pour que le nom et le numéro passent au-dessus des roues)
  bx(g, x0, y0, L, W, 11, 3, Y, { ol: OL });
  // habitacle : pare-brise, toit, flanc vitré, lunette arrière
  const xa = x0 + 0.8;
  const xb = x0 + L - 0.3;
  const ya = y0 + 0.12;
  const yb = y0 + W - 0.12;
  const z1 = 14;
  const z2 = 22;
  const xa2 = xa + 0.6;
  const xb2 = xb - 0.18;
  const q = (x: number, y: number, z: number): Pt => up(P(x, y), z);
  poly(g, [q(xa, ya, z1), q(xa, yb, z1), q(xa2, yb, z2), q(xa2, ya, z2)], "#3b5578", "#1d2433");
  poly(g, [q(xa2, ya, z2), q(xb2, ya, z2), q(xb2, yb, z2), q(xa2, yb, z2)], Y, OL);
  poly(g, [q(xa, yb, z1), q(xb, yb, z1), q(xb2, yb, z2), q(xa2, yb, z2)], shade(Y, 0.84), OL);
  const xm = (xa2 + xb2) / 2;
  poly(g, [q(xa + 0.15, yb, z1 + 1), q(xm - 0.07, yb, z1 + 1), q(xm - 0.07, yb, z2 - 1), q(xa2 + 0.03, yb, z2 - 1)], GLASS);
  poly(g, [q(xm + 0.07, yb, z1 + 1), q(xb - 0.08, yb, z1 + 1), q(xb2 - 0.04, yb, z2 - 1), q(xm + 0.07, yb, z2 - 1)], GLASS);
  poly(g, [q(xb, yb, z1), q(xb, ya, z1), q(xb2, ya, z2), q(xb2, yb, z2)], shade(Y, 0.68), OL);
  poly(g, [q(xb, yb - 0.12, z1 + 1), q(xb, ya + 0.12, z1 + 1), q(xb2, ya + 0.14, z2 - 1), q(xb2, yb - 0.14, z2 - 1)], GLASS);
  // bas de caisse, puis roues par-dessus
  fr(g, FL(x0, y0 + W, L, 3), 0, 0, Math.round(L * 12), 1, "#1d1d1f");
  for (const u of [x0 + 0.75, x0 + L - 0.8]) {
    const p = P(u, y0 + W);
    const X = Math.round(p[0]);
    const Yp = Math.round(p[1]);
    g.fillStyle = "#14121a";
    g.fillRect(X - 3, Yp - 7, 7, 9);
    g.fillRect(X - 4, Yp - 6, 9, 7);
    g.fillStyle = "#9aa3ad";
    g.fillRect(X - 1, Yp - 4, 3, 3);
    g.fillStyle = "#d8d8d8";
    g.fillRect(X, Yp - 3, 1, 1);
  }
  // flanc : « ADRIEN » en blanc et rond blanc n°27 (pas de bandes)
  const F = FL(x0, y0 + W, L, 3);
  ftx(g, F, 4, 5, "ADRIEN", "#ffffff");
  fr(g, F, 32, 4, 6, 7, "#ffffff");
  fr(g, F, 31, 5, 8, 5, "#ffffff");
  ftx(g, F, 32, 5, "27", "#c0392b");
  // hayon : feux rouges, plaque blanche à bande bleue, losange argenté
  const G = FR(x0 + L, y0, W, 3);
  fr(g, G, 1, 6, 3, 2, "#e0312f");
  fr(g, G, G.len - 4, 6, 3, 2, "#e0312f");
  fr(g, G, 7, 1, 7, 3, "#ffffff");
  fr(g, G, 7, 1, 1, 3, "#2f6fd6");
  for (const [i, j] of [[10, 6], [9, 7], [11, 7], [10, 8]]) fr(g, G, i, j, 1, 1, "#d8dde3");
  // rétroviseur
  const m = q(xa + 0.05, yb + 0.06, z1 + 1);
  g.fillStyle = OL;
  g.fillRect(Math.round(m[0]) - 2, Math.round(m[1]) - 1, 3, 2);
}

/** Sprite de la Mégane garée ; le rendu le décale de dx cases le long de x. */
export function makeCar(): Sprite {
  const { x0, y0, L, W } = CAR;
  const pts: Pt[] = [];
  for (const [a, b] of [[x0 - 0.3, y0 - 0.3], [x0 + L + 0.3, y0 - 0.3], [x0 - 0.3, y0 + W + 0.3], [x0 + L + 0.3, y0 + W + 0.3]]) {
    const p = P(a, b);
    pts.push([p[0], p[1] + 4], [p[0], p[1] - 24]);
  }
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const bounds: [number, number, number, number] = [
    Math.floor(Math.min(...xs)) - 2,
    Math.floor(Math.min(...ys)) - 2,
    Math.ceil(Math.max(...xs)) + 2,
    Math.ceil(Math.max(...ys)) + 2,
  ];
  return makeLoose(bounds, x0 + L / 2 + y0 + W / 2, drawCar, "car");
}
