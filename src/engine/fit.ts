import { SCENE_H, SCENE_W } from "./iso";
import type { Mode } from "./world";

/** Taille minimale du canvas, en pixels de scène. */
export const MIN_W = 1024;
export const MIN_H = 620;

export interface Fit {
  /** Taille du canvas (pixels de scène). */
  cw: number;
  ch: number;
  /** Pixels d'écran par pixel de canvas (cw × scale = W). */
  scale: number;
  /** Décalage de la scène 960 × 540 dans le canvas. */
  offX: number;
  offY: number;
}

/**
 * Canvas qui remplit W × H px d'écran : la plus petite des deux échelles garde au moins
 * 1024 × 620 pixels de scène, l'autre dimension s'allonge pour remplir la zone.
 */
export function fitCanvas(W: number, H: number): Fit {
  // conteneur pas encore mesuré : taille minimale à l'échelle 1
  const empty = !(W > 0 && H > 0);
  const w = empty ? MIN_W : W;
  const h = empty ? MIN_H : H;
  const s = Math.min(w / MIN_W, h / MIN_H);
  const cw = Math.max(MIN_W, Math.round(w / s));
  const ch = Math.max(MIN_H, Math.round(h / s));
  return {
    cw,
    ch,
    scale: w / cw,
    offX: Math.round((cw - SCENE_W) / 2),
    offY: Math.round((ch - SCENE_H) / 2) + 14,
  };
}

/** Ambiance selon l'heure locale. */
export function modeForHour(h: number): Mode {
  if (h < 6 || h >= 22) return "nuit";
  if (h < 10) return "matin";
  if (h < 18) return "jour";
  return "soir";
}

/** Coordonnées client (souris) → coordonnées de scène, via le rectangle affiché du canvas. */
export function clientToScene(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  fit: Pick<Fit, "cw" | "ch" | "offX" | "offY">,
): [x: number, y: number] {
  const x = ((clientX - rect.left) / (rect.width || 1)) * fit.cw - fit.offX;
  const y = ((clientY - rect.top) / (rect.height || 1)) * fit.ch - fit.offY;
  return [x, y];
}
