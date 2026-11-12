import { createRequire } from "node:module";

// `canvas` (binaire natif) est une dépendance optionnelle : si elle manque, les tests de rendu sont ignorés.
type CanvasModule = typeof import("canvas");
let mod: CanvasModule | null = null;
try {
  mod = createRequire(import.meta.url)("canvas") as CanvasModule;
} catch {
  mod = null;
}

export const canvasAvailable = mod !== null;
export const SKIP_REASON = "paquet optionnel « canvas » indisponible (binaire natif non installé)";
if (!canvasAvailable) console.warn(`[tests] Tests de rendu ignorés : ${SKIP_REASON}`);
export const createCanvas = (w: number, h: number) => {
  if (!mod) throw new Error(SKIP_REASON);
  return mod.createCanvas(w, h);
};
