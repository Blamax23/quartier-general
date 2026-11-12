import { PROPS, type Prop } from "@/data/props";
import { board, cabinet, chair, plant, rack, shelf, table } from "./furniture";
import { decorCommon } from "./decorCommon";
import { decorDev } from "./decorDev";
import { decorVideo } from "./decorVideo";
import { makeItem, type Draw, type ItemSpec, type Sprite } from "./sprites";
import type { Light, WorldEnv } from "./world";

/** Ajoute un objet sur mesure : emprise (x,y,w,d) en cases, hauteur h px. */
export type Add = (
  x: number,
  y: number,
  w: number,
  d: number,
  h: number,
  draw: Draw,
  opt?: Omit<Partial<ItemSpec>, "x" | "y" | "w" | "d" | "h" | "draw">,
) => void;

export interface DecorKit {
  I: Add;
  light: (x: number, y: number, r: number, color: string, on?: () => boolean) => void;
  env: WorldEnv;
}

function propSprites(p: Prop, env: WorldEnv): Sprite[] {
  switch (p.kind) {
    case "plant":
      return plant(p.x, p.y, p.variant);
    case "board":
      return board(p.x, p.y, p.w, p.h, p.board, p.along);
    case "rack":
      return rack(p.x, p.y, p.w, p.d, p.h, p.color, () => Math.floor(env.time() * 2) % 2);
    case "shelf":
      return shelf(p.x, p.y, p.w, p.d, p.h, p.along, p.color);
    case "cabinet":
      return cabinet(p.x, p.y, p.w, p.d, p.h, p.color, p.along);
    case "table":
      return table(p.x, p.y, p.w, p.d, p.h, p.color);
    case "chair":
      return chair(p.x, p.y, p.facing, p.color);
  }
}

/** Tout le décor : objets paramétriques (PROPS) et mobilier sur mesure de chaque salle. */
export function buildDecor(env: WorldEnv): { sprites: Sprite[]; lights: Light[] } {
  const sprites: Sprite[] = [];
  const lights: Light[] = [];
  for (const p of PROPS) sprites.push(...propSprites(p, env));
  const kit: DecorKit = {
    env,
    I: (x, y, w, d, h, draw, opt) => sprites.push(...makeItem({ ...opt, x, y, w, d, h, draw })),
    light: (x, y, r, color, on = () => true) => lights.push({ x, y, r, color, on }),
  };
  decorVideo(kit);
  decorCommon(kit);
  decorDev(kit);
  return { sprites, lights };
}
