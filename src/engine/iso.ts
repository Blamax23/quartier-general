/** Projection isométrique de la grille (unités de case) vers l'écran (pixels de scène). */
export const HW = 12;
export const HH = 6;
export const OX = 348;
export const OY = 78;
export const WALL = 56;
export const SCENE_W = 960;
export const SCENE_H = 540;

export type Pt = [number, number];

export function P(x: number, y: number): Pt {
  return [OX + (x - y) * HW, OY + (x + y) * HH];
}

/** Relève un point de h pixels. */
export function up(p: Pt, h: number): Pt {
  return [p[0], p[1] - h];
}
