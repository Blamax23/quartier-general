import { describe, expect, it } from "vitest";
import { HH, HW, OX, OY, P, SCENE_H, SCENE_W, WALL, up } from "@/engine/iso";

describe("iso", () => {
  it("projette les coins de la grille 48 × 26", () => {
    expect(P(0, 0)).toEqual([348, 78]);
    expect(P(48, 26)).toEqual([612, 522]);
  });
  it("expose les constantes", () => {
    expect([HW, HH, OX, OY, WALL, SCENE_W, SCENE_H]).toEqual([
      12, 6, 348, 78, 56, 960, 540,
    ]);
  });
  it("up relève un point de h pixels", () => {
    expect(up([10, 20], 5)).toEqual([10, 15]);
  });
});
