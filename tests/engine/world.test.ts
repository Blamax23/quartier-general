// @vitest-environment node
import { canvasAvailable, createCanvas, SKIP_REASON } from "./nodeCanvas";
import { describe, expect, it } from "vitest";
import { AGENTS, deskRect } from "@/data/agents";
import { ROOMS, type Room, type RoomId } from "@/data/rooms";
import { PROPS } from "@/data/props";
import { makeCar } from "@/engine/car";
import { textWidth } from "@/engine/font";
import { BOARD_TITLES, titleCol } from "@/engine/furniture";
import { buildBackground } from "@/engine/ground";
import {
  hull,
  makeItem,
  setCanvasFactory,
  sliceRects,
  snapAlpha,
  type Sprite,
} from "@/engine/sprites";
import {
  buildWorld,
  deskLayout,
  doorIndex,
  wallSegments,
  type Mode,
  type Segment,
  type WorldEnv,
} from "@/engine/world";

const room = (id: RoomId): Room => ROOMS.find((r) => r.id === id)!;
const overlaps = (s: Segment, a: number, b: number) =>
  s.a < b - 1e-6 && s.b > a + 1e-6;

// Canvas 2D réel sous Node (paquet `canvas`), avant toute construction.
if (canvasAvailable) setCanvasFactory((w, h) => createCanvas(w, h) as unknown as HTMLCanvasElement);

function pixels(c: HTMLCanvasElement): Uint8ClampedArray {
  return c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
}
function countColor(c: HTMLCanvasElement, hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const d = pixels(c);
  let k = 0;
  for (let i = 0; i < d.length; i += 4)
    if (d[i] === r && d[i + 1] === g && d[i + 2] === b && d[i + 3] === 255)
      k++;
  return k;
}
function same(a: HTMLCanvasElement, b: HTMLCanvasElement): boolean {
  const x = pixels(a);
  const y = pixels(b);
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

describe.skipIf(!canvasAvailable)("wallSegments", () => {
  it("web : saute le segment de porte x∈[35,36] côté bas", () => {
    const bottom = wallSegments(room("web")).filter(
      (s) => s.axis === "x" && s.c === 13,
    );
    expect(bottom.some((s) => overlaps(s, 35, 36))).toBe(false);
    expect(bottom.some((s) => s.a === 34 && s.b === 35)).toBe(true);
    expect(bottom.some((s) => s.a === 36 && s.b === 37)).toBe(true);
    // le côté haut est complet
    const top = wallSegments(room("web")).filter(
      (s) => s.axis === "x" && s.c === 8,
    );
    expect(top.reduce((t, s) => t + (s.b - s.a), 0)).toBeCloseTo(8.5);
  });

  it("salles du bas : porte en haut à k = max(1, ⌊w⌋−2)", () => {
    for (const id of [
      "veille",
      "finance",
      "wc",
      "print",
      "box",
      "parking",
    ] as RoomId[]) {
      const r = room(id);
      const [x, y, w, h] = r.rect;
      const k = Math.max(1, Math.floor(w) - 2);
      expect(doorIndex(r)).toBe(k);
      const segs = wallSegments(r);
      const top = segs.filter((s) => s.axis === "x" && s.c === y);
      expect(top.some((s) => overlaps(s, x + k, x + k + 1))).toBe(false);
      expect(top.reduce((t, s) => t + (s.b - s.a), 0)).toBeCloseTo(w - 1);
      const bottom = segs.filter((s) => s.axis === "x" && s.c === y + h);
      expect(bottom.reduce((t, s) => t + (s.b - s.a), 0)).toBeCloseTo(w);
    }
  });

  it("salles du haut : porte en bas à k = ⌊w/2⌋", () => {
    const r = room("adrien");
    expect(doorIndex(r)).toBe(3);
  });

  it("hauteurs : verre 14, wc 22, parking 10", () => {
    for (const r of ROOMS) {
      const want = r.id === "parking" ? 10 : r.id === "wc" ? 22 : 14;
      const segs = wallSegments(r);
      expect(segs.length).toBeGreaterThan(0);
      for (const s of segs) {
        expect(s.height).toBe(want);
        expect(s.glass).toBe(!r.solid);
      }
    }
  });

  it("parking : pas de paroi côté porte de garage (x = 1)", () => {
    const segs = wallSegments(room("parking"));
    expect(segs.some((s) => s.axis === "y" && s.c === 1)).toBe(false);
  });

  it("segments d'au plus 1 case", () => {
    for (const r of ROOMS)
      for (const s of wallSegments(r))
        expect(s.b - s.a).toBeLessThanOrEqual(1 + 1e-9);
  });
});

describe.skipIf(!canvasAvailable)("deskLayout", () => {
  it("écran visible côté agent pour N et W uniquement", () => {
    for (const a of AGENTS) {
      const L = deskLayout(a);
      expect(L.rect).toEqual(deskRect(a.seat));
      expect(L.screenVisible).toBe(
        a.seat.facing === "N" || a.seat.facing === "W",
      );
      expect(L.monitors.length).toBe(a.seat.laptop ? 1 : a.seat.screens);
    }
  });
});

describe.skipIf(!canvasAvailable)("sprites", () => {
  it("hull : enveloppe convexe d'un carré avec point intérieur", () => {
    const h = hull([
      [0, 0],
      [2, 0],
      [1, 1],
      [2, 2],
      [0, 2],
    ]);
    expect(h).toHaveLength(4);
    expect(h).not.toContainEqual([1, 1]);
  });

  it("sliceRects : > 1,3 case découpé en tranches, débord 0,04", () => {
    expect(sliceRects({ x: 0, y: 0, w: 1.2, d: 0.5 })).toHaveLength(1);
    const s = sliceRects({ x: 2, y: 5, w: 3, d: 0.5 });
    expect(s).toHaveLength(3);
    expect(s[1]).toMatchObject({ x: 3, y: 5, w: 1, d: 0.5, e: 0.04 });
    const v = sliceRects({ x: 0, y: 0, w: 0.2, d: 2.5 });
    expect(v).toHaveLength(3);
    expect(v[0].d).toBeCloseTo(2.5 / 3);
    expect(sliceRects({ x: 0, y: 0, w: 3, d: 1, whole: true })).toHaveLength(
      1,
    );
    expect(sliceRects({ x: 0, y: 0, w: 1, d: 1 })[0].e).toBe(0);
  });

  it("snapAlpha : < 120 → 0, sinon 255", () => {
    const d = new Uint8ClampedArray([0, 0, 0, 119, 0, 0, 0, 120, 0, 0, 0, 3]);
    snapAlpha(d);
    expect([d[3], d[7], d[11]]).toEqual([0, 255, 0]);
  });

  it("makeItem : une tranche par case, profondeur = centre + biais, frames", () => {
    let f = 0;
    const sl = makeItem({
      x: 1,
      y: 1,
      w: 3,
      d: 0.5,
      h: 10,
      frames: 2,
      frame: () => f,
      bias: 0.1,
      draw: (g, fr) => {
        g.fillStyle = fr ? "#ff0000" : "#00ff00";
        g.fillRect(-1000, -1000, 4000, 4000);
      },
    });
    expect(sl).toHaveLength(3);
    expect(sl[0].depth).toBeCloseTo(1.5 + 1.25 + 0.1);
    expect(sl[0].canvases).toHaveLength(2);
    expect(sl[0].frame()).toBe(0);
    f = 1;
    expect(sl[2].frame()).toBe(1);
    expect(countColor(sl[0].canvases[1], "#ff0000")).toBeGreaterThan(0);
  });

  it("makeItem : le verre garde sa transparence", () => {
    const draw = (g: CanvasRenderingContext2D) => {
      g.globalAlpha = 0.32;
      g.fillStyle = "#ffffff";
      g.fillRect(-1000, -1000, 4000, 4000);
    };
    const [glass] = makeItem({ x: 1, y: 1, w: 1, d: 0.1, h: 10, glass: true, draw });
    const [solid] = makeItem({ x: 1, y: 1, w: 1, d: 0.1, h: 10, draw });
    const ag = pixels(glass.canvases[0]);
    const as = pixels(solid.canvases[0]);
    expect(ag[3]).toBeGreaterThan(0);
    expect(ag[3]).toBeLessThan(255);
    expect(as[3]).toBe(0);
  });
});

describe.skipIf(!canvasAvailable)("buildWorld", () => {
  const on = new Set<string>();
  const env: WorldEnv = {
    screenOn: (id) => on.has(id),
    flash: () => null,
    flags: {
      cafe: false,
      micro: false,
      print: false,
      frigo: false,
      wc: false,
      away: false,
    },
    time: () => 0,
  };
  const world = canvasAvailable ? buildWorld(env) : (undefined as never);
  const desks = (): Sprite[] =>
    world.sprites.filter((s) => s.id?.startsWith("desk:"));

  it("un bureau par agent (29)", () => {
    expect(desks()).toHaveLength(29);
    expect(world.glowPoints.size).toBe(29);
    for (const a of AGENTS) expect(world.deskOf(a.id)).toEqual(deskRect(a.seat));
  });

  it("écrans visibles pour N et W, dos de l'écran pour S et E", () => {
    for (const a of AGENTS) {
      const s = world.sprites.find((x) => x.id === "desk:" + a.id)!;
      expect(s.canvases).toHaveLength(2);
      const visible = a.seat.facing === "N" || a.seat.facing === "W";
      expect(same(s.canvases[0], s.canvases[1])).toBe(!visible);
    }
  });

  it("l'image du bureau suit screenOn", () => {
    const s = world.sprites.find((x) => x.id === "desk:lucas")!;
    expect(s.frame()).toBe(0);
    on.add("lucas");
    expect(s.frame()).toBe(1);
    on.delete("lucas");
  });

  it("frames animées pilotées par les drapeaux", () => {
    const cafe = world.sprites.filter((s) => s.id === "cafe:machine");
    expect(cafe.length).toBeGreaterThan(0);
    expect(cafe[0].frame()).toBe(0);
    env.flags.cafe = true;
    expect(cafe[0].frame()).toBe(1);
    env.flags.cafe = false;
  });

  it("frames relisent env.flags même si l'objet est remplacé", () => {
    const ids = ["cafe:machine", "cuisine:frigo", "cuisine:micro", "wc:light", "print"];
    const spr = ids.map((id) => world.sprites.find((s) => s.id === id)!);
    for (const s of spr) expect(s.frame()).toBe(0);
    const before = env.flags;
    env.flags = { cafe: true, micro: true, print: true, frigo: true, wc: true, away: false };
    for (const s of spr) expect(s.frame()).toBe(1);
    env.flags = before;
    for (const s of spr) expect(s.frame()).toBe(0);
  });

  it("parois : une tranche par segment", () => {
    const n = ROOMS.reduce((t, r) => t + wallSegments(r).length, 0);
    expect(world.sprites.filter((s) => s.id === "wall")).toHaveLength(n);
  });

  it("aucun sprite n'est vide", () => {
    for (const s of world.sprites) {
      expect(s.canvases.length).toBeGreaterThan(0);
      expect(s.canvases[0].width).toBeGreaterThan(0);
    }
  });

  it("lumières : lampes, ring light, néons, réverbères", () => {
    expect(world.lights.length).toBeGreaterThan(8);
    for (const l of world.lights) expect(typeof l.on()).toBe("boolean");
  });

  it("couche statique : cache par ambiance, fenêtres selon l'ambiance", () => {
    const jour = world.staticLayer("jour");
    expect(world.staticLayer("jour")).toBe(jour);
    const nuit = world.staticLayer("nuit");
    expect(nuit).not.toBe(jour);
    expect(jour.width).toBe(960);
    expect(jour.height).toBe(540);
    expect(same(jour, nuit)).toBe(false);
    // seules les fenêtres changent : un pixel de sol est identique
    const floorPx = (c: HTMLCanvasElement) => [
      ...c.getContext("2d")!.getImageData(480, 300, 1, 1).data,
    ];
    expect(floorPx(nuit)).toEqual(floorPx(jour));
    const modes: Mode[] = ["matin", "soir"];
    for (const m of modes) expect(world.staticLayer(m).width).toBe(960);
  });

  it("pas d'aléa au chargement : deux mondes identiques", () => {
    const w2 = buildWorld(env);
    expect(w2.sprites.length).toBe(world.sprites.length);
    const i = world.sprites.findIndex((s) => s.id === "desk:nina");
    expect(same(world.sprites[i].canvases[1], w2.sprites[i].canvases[1])).toBe(
      true,
    );
  });
});

describe.skipIf(!canvasAvailable)("textes en français", () => {
  it("les titres de tableaux tiennent dans leur panneau", () => {
    const boards = PROPS.filter((p) => p.kind === "board");
    let checked = 0;
    for (const b of boards) {
      if (b.kind !== "board") continue;
      const title = BOARD_TITLES[b.board];
      if (!title) continue;
      const L = Math.round(b.w * 12);
      const col = titleCol(L, title);
      // intérieur du panneau : colonnes 1 … L − 2
      expect(col).toBeGreaterThanOrEqual(1);
      expect(col + textWidth(title) - 2).toBeLessThanOrEqual(L - 2);
      checked++;
    }
    expect(checked).toBe(2);
    expect(Object.values(BOARD_TITLES)).toEqual(["BOGUES", "INFOS"]);
  });
});

describe.skipIf(!canvasAvailable)("décor extérieur", () => {
  it("buildBackground : taille du canvas, ciel différent la nuit", () => {
    const a = buildBackground("jour", 1024, 620, 32, 54);
    const b = buildBackground("nuit", 1024, 620, 32, 54);
    expect([a.width, a.height]).toEqual([1024, 620]);
    const pa = a.getContext("2d")!.getImageData(5, 5, 1, 1).data;
    const pb = b.getContext("2d")!.getImageData(5, 5, 1, 1).data;
    expect(pa[3]).toBe(255);
    expect([...pa]).not.toEqual([...pb]);
  });

  it("makeCar : Mégane orange, garée, une image", () => {
    const car = makeCar();
    expect(car.canvases).toHaveLength(1);
    expect(car.frame()).toBe(0);
    expect(car.depth).toBeCloseTo(11.4 + 1.8 + 22.75 + 0.825);
    expect(countColor(car.canvases[0], "#f07a1e")).toBeGreaterThan(50);
    expect(countColor(car.canvases[0], "#ffffff")).toBeGreaterThan(10);
  });
});

it.runIf(!canvasAvailable)("canvas indisponible : tests de rendu ignorés", (ctx) => ctx.skip(SKIP_REASON));
