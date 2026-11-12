import type { HairStyle, Look } from "@/data/agents";
import type { Facing } from "@/data/rooms";
import type { Hold, Pose } from "@/sim/types";
import { rr, shade, type Ctx } from "./pixel";

export const HAIR_STYLES: readonly HairStyle[] = ["short", "long", "bun", "pony", "curly", "bob", "bald", "cap", "beanie"];

/** Couleur des contours des personnages. */
export const OUTLINE = "#2b2433";
const INK = "#1d1b22";
const SHOE = "#2a2230";
const DEFAULT_CAP = "#1d1d1f";
const DEFAULT_BEANIE = "#e05a4f";

export type PartKind =
  | "shadow" | "leg" | "shoe" | "torso" | "torsoShade" | "arm" | "hand" | "neck" | "head"
  | "jacket" | "hoodie" | "tie" | "eyes" | "mouth" | "ear" | "cheek"
  | "hair" | "cap" | "beanie" | "glasses" | "beard" | "headset" | "phones"
  | "mug" | "folder" | "paper" | "cam";

/** Rectangle arrondi d'un avatar, relatif au point au sol (pieds), déjà miroité. */
export interface Part {
  kind: PartKind;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  /** Reçoit un contour d'un pixel (passe de contours avant la passe de remplissage). */
  outline: boolean;
  radius: 0 | 1 | 2 | 3;
  round?: "t" | "b";
}

/**
 * Pièces d'un avatar (fonction pure). Vue de dos pour N et W (pas de visage), miroir pour S et W,
 * assis : pas de jambes et corps abaissé de 3 px. `step` alterne les jambes pendant la marche.
 */
export function avatarParts(look: Look, dir: Facing, pose: Pose, hold: Hold, step: 0 | 1 = 0): Part[] {
  const back = dir === "N" || dir === "W";
  const mirror = dir === "S" || dir === "W";
  const seated = pose === "sit";
  const oy = seated ? 3 : 0;
  const ex = look.extras;
  const sk = look.skin;
  const sh = look.shirt;
  const hc = look.hairColor;
  const capC = ex.cap ?? DEFAULT_CAP;
  const beanieC = ex.beanie ?? DEFAULT_BEANIE;
  const parts: Part[] = [];
  /** o = contour ; r = rayon ; m = arrondi haut/bas seul. */
  const R = (kind: PartKind, x: number, y: number, w: number, h: number, color: string, o = true, r: Part["radius"] = 0, m?: "t" | "b") => {
    const p: Part = { kind, x, y: y + oy, w, h, color, outline: o, radius: r };
    if (m) p.round = m;
    parts.push(p);
  };

  if (!seated) {
    // à l'arrêt les deux jambes sont au même niveau ; en marche, l'une se lève à chaque pas
    const l = pose === "walk" && step === 1 ? -1 : 0;
    const r = pose === "walk" && step === 0 ? -1 : 0;
    R("leg", -4, -9 + l, 3, 7, look.pants);
    R("leg", 0, -9 + r, 3, 7, look.pants);
    R("shoe", -4, -2 + l, 3, 2, SHOE);
    R("shoe", 0, -2 + r, 4, 2, SHOE);
  }

  // buste
  const sd = shade(sh, 0.78);
  R("torso", -5, -19, 10, 10, sh, true, 2, "t");
  R("torsoShade", 1, -17, 4, 8, sd, false);
  R("arm", -7, -17, 2, 6, sd, true, 1, "b");
  R("arm", 5, -17, 2, 6, sh, true, 1, "b");
  R("hand", -7, -11, 2, 2, sk);
  R("hand", 5, -11, 2, 2, sk);
  if (ex.jacket) {
    R("jacket", -1, -18, 2, 9, "#ffffff", false);
    R("jacket", -5, -15, 10, 1, "#ffffff", false);
  }
  if (ex.hoodie) {
    R("hoodie", -3, -20, 6, 2, shade(sh, 1.3), false);
    if (!back) R("hoodie", -1, -17, 1, 4, "#cfd8e3", false);
  }
  if (ex.tie && !back) R("tie", 0, -18, 1, 6, "#c0392b", false);

  // tête
  R("neck", -1, -20, 3, 1, shade(sk, 0.85));
  R("head", -5, -31, 11, 11, sk, true, 3);

  const st = look.hair;
  if (!back) {
    R("eyes", 1, -26, 1, 2, INK, false);
    R("eyes", 4, -26, 1, 2, INK, false);
    R("mouth", 2, -23, 2, 1, shade(sk, 0.75), false);
    R("ear", -3, -26, 1, 2, shade(sk, 0.85), false);
    R("cheek", 4, -24, 1, 1, "#f3a3a0", false);
    switch (st) {
      case "short":
      case "pony":
        R("hair", -5, -32, 11, 4, hc, true, 3, "t");
        R("hair", -5, -28, 3, 4, hc, false);
        if (st === "pony") R("hair", -8, -29, 3, 8, hc, true, 1, "b");
        break;
      case "long":
        R("hair", -5, -32, 11, 4, hc, true, 3, "t");
        R("hair", -6, -29, 4, 12, hc, true, 1, "b");
        break;
      case "bun":
        R("hair", -5, -32, 11, 4, hc, true, 3, "t");
        R("hair", -5, -28, 3, 3, hc, false);
        R("hair", -4, -35, 5, 4, hc, true, 1);
        break;
      case "curly":
        R("hair", -6, -34, 13, 6, hc, true, 3, "t");
        R("hair", -6, -28, 4, 5, hc, true, 1, "b");
        break;
      case "bob":
        R("hair", -6, -32, 12, 5, hc, true, 3, "t");
        R("hair", -6, -28, 4, 8, hc, true, 1, "b");
        R("hair", 5, -28, 1, 4, hc, false);
        break;
      case "bald":
        R("hair", -5, -28, 2, 4, hc, false);
        break;
      case "cap":
        R("hair", -5, -28, 3, 3, hc, false);
        R("cap", -5, -34, 11, 4, capC, true, 3, "t");
        R("cap", 4, -31, 5, 1, shade(capC, 0.7));
        break;
      case "beanie":
        R("hair", -5, -28, 2, 3, hc, false);
        R("beanie", -5, -35, 11, 6, beanieC, true, 3, "t");
        R("beanie", -5, -30, 11, 1, shade(beanieC, 0.75), false);
        break;
    }
    if (ex.glasses) {
      R("glasses", 0, -27, 6, 1, INK, false);
      R("glasses", 0, -26, 1, 1, INK, false);
      R("glasses", 3, -26, 1, 1, INK, false);
    }
    if (ex.beard) {
      R("beard", 0, -24, 6, 3, hc, false);
      R("beard", -1, -25, 1, 3, hc, false);
    }
    if (ex.headset) {
      R("headset", -5, -33, 11, 1, INK, false);
      R("headset", -6, -28, 2, 4, INK);
      R("headset", 1, -23, 4, 1, INK, false);
    } else if (ex.phones) {
      R("phones", -5, -33, 11, 1, INK, false);
      R("phones", -6, -28, 2, 4, ex.phones);
    }
  } else {
    R("ear", 4, -26, 1, 2, shade(sk, 0.85), false);
    switch (st) {
      case "short":
      case "pony":
      case "bun":
        R("hair", -5, -32, 11, 9, hc, true, 3, "t");
        if (st === "bun") R("hair", -3, -35, 5, 4, hc, true, 1);
        if (st === "pony") R("hair", -1, -25, 3, 7, hc, true, 1, "b");
        break;
      case "long":
        R("hair", -5, -32, 11, 9, hc, true, 3, "t");
        R("hair", -5, -23, 10, 5, hc, true, 1, "b");
        break;
      case "curly":
        R("hair", -6, -34, 13, 11, hc, true, 3);
        break;
      case "bob":
        R("hair", -6, -32, 12, 10, hc, true, 3, "t");
        break;
      case "bald":
        R("hair", -5, -27, 11, 3, hc);
        break;
      case "cap":
        R("hair", -5, -29, 11, 5, hc);
        R("cap", -5, -34, 11, 5, capC, true, 3, "t");
        break;
      case "beanie":
        R("hair", -5, -29, 11, 5, hc);
        R("beanie", -5, -35, 11, 6, beanieC, true, 3, "t");
        break;
    }
    if (ex.headset || ex.phones) {
      const k = ex.headset ? "headset" : "phones";
      R(k, -5, -33, 11, 1, INK, false);
      R(k, 4, -28, 2, 4, ex.headset ? INK : (ex.phones ?? INK));
    }
  }

  // objets portés
  if (hold && !back) {
    if (hold === "mug") {
      R("mug", 5, -14, 3, 3, "#ffffff");
      R("mug", 5, -14, 3, 1, "#6b3e1f", false);
    } else if (hold === "folder") R("folder", 2, -16, 6, 5, "#ffd257", true, 1);
    else if (hold === "paper") R("paper", 4, -15, 4, 5, "#ffffff");
    else if (hold === "cam") {
      R("cam", 3, -18, 6, 4, "#1d1d1f", true, 1);
      R("cam", 8, -17, 2, 2, "#3a3d46");
    }
  } else if (hold === "cam") R("cam", -6, -19, 3, 7, "#1d1d1f", true, 1);
  else if (hold === "folder") R("folder", -8, -16, 3, 5, "#ffd257");

  if (mirror) for (const p of parts) p.x = -(p.x + p.w);
  // ombre au sol (non miroitée), dessinée en premier
  if (!seated) parts.unshift({ kind: "shadow", x: -5, y: -2, w: 11, h: 3, color: "#000000", outline: false, radius: 1 });
  return parts;
}

export type AvatarCtx = Ctx & Partial<Pick<CanvasRenderingContext2D, "globalAlpha">>;

/** Dessine les pièces au point au sol (X, Y) : ombre translucide, contours, puis remplissages. */
export function drawAvatar(g: AvatarCtx, parts: readonly Part[], X: number, Y: number): void {
  for (const p of parts) {
    if (p.kind !== "shadow") continue;
    const a = g.globalAlpha ?? 1;
    g.globalAlpha = a * 0.22;
    g.fillStyle = p.color;
    rr(g, X + p.x, Y + p.y, p.w, p.h, p.radius);
    g.globalAlpha = a;
  }
  g.fillStyle = OUTLINE;
  for (const p of parts)
    if (p.outline) rr(g, X + p.x - 1, Y + p.y - 1, p.w + 2, p.h + 2, p.radius ? p.radius + 1 : 0, p.round);
  for (const p of parts) {
    if (p.kind === "shadow") continue;
    g.fillStyle = p.color;
    rr(g, X + p.x, Y + p.y, p.w, p.h, p.radius, p.round);
  }
}
