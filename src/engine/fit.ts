import { SCENE_H, SCENE_W } from "./iso";
import type { Mode } from "./world";

/** Taille minimale du canvas dans le repli fractionnaire (échelle < ×2), en pixels de scène. */
export const MIN_W = 1024;
export const MIN_H = 620;

export interface Fit {
  /** Taille du canvas (pixels de scène). */
  cw: number;
  ch: number;
  /** Pixels CSS par pixel de canvas (cw × scale = W). */
  scale: number;
  /** Décalage de la scène 960 × 540 dans le canvas. */
  offX: number;
  offY: number;
}

/** Échelle entière minimale (en pixels physiques) pour laquelle on garde des pixels nets. */
const MIN_INT_SCALE = 2;
/** Le bâtiment descend un peu plus bas que le centre : la scène est décalée de 14 px vers le bas. */
const SHIFT_Y = 14;

/**
 * Canvas affiché sur W × H px CSS, avec `dpr` pixels physiques par px CSS.
 *
 * - Si l'écran a la place pour au moins ×2 en pixels physiques, on prend la plus grande
 *   échelle entière s qui fait tenir 960 × 540 : chaque pixel de scène fait exactement s × s
 *   pixels physiques (nets, comme le demande la spec à ×2 en 1080p), le canvas s'allonge
 *   pour remplir la zone.
 * - Sinon, repli fractionnaire : au moins 1024 × 620 pixels de scène, étirés sur la zone.
 */
export function fitCanvas(W: number, H: number, dpr = 1): Fit {
  // conteneur pas encore mesuré : taille minimale à l'échelle 1
  const empty = !(W > 0 && H > 0);
  const w = empty ? MIN_W : W;
  const h = empty ? MIN_H : H;
  const d = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const wd = w * d;
  const hd = h * d;
  const si = Math.floor(Math.min(wd / SCENE_W, hd / SCENE_H));
  if (!empty && si >= MIN_INT_SCALE) {
    const cw = Math.max(SCENE_W, Math.round(wd / si));
    const ch = Math.max(SCENE_H, Math.round(hd / si));
    return {
      cw,
      ch,
      scale: w / cw,
      offX: Math.max(0, Math.round((cw - SCENE_W) / 2)),
      offY: Math.max(0, Math.min(Math.round((ch - SCENE_H) / 2) + SHIFT_Y, ch - SCENE_H)),
    };
  }
  const s = Math.min(w / MIN_W, h / MIN_H);
  const cw = Math.max(MIN_W, Math.round(w / s));
  const ch = Math.max(MIN_H, Math.round(h / s));
  return {
    cw,
    ch,
    scale: w / cw,
    offX: Math.round((cw - SCENE_W) / 2),
    offY: Math.round((ch - SCENE_H) / 2) + SHIFT_Y,
  };
}

/** Hauteur minimale du bureau hors plein écran (px CSS). */
export const MIN_OFFICE_H = 480;

/**
 * Taille du bureau hors plein écran : toute la largeur du conteneur et la hauteur visible
 * de la fenêtre sous le haut du bureau (`top`, mesuré dans le document, indépendant du
 * défilement), jamais moins de `minH`.
 */
export function officeViewport(v: {
  containerWidth: number;
  innerWidth: number;
  innerHeight: number;
  top: number;
  minH?: number;
}): { W: number; H: number } {
  const W = v.containerWidth > 0 ? v.containerWidth : v.innerWidth;
  const H = Math.max(v.minH ?? MIN_OFFICE_H, Math.round(v.innerHeight - Math.max(0, v.top)));
  return { W, H };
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
