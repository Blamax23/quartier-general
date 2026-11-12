import { describe, expect, it } from "vitest";
import { P } from "@/engine/iso";
import { FL, FR, bx, fr, poly, rr, shade } from "@/engine/pixel";
import { fakeCtx } from "./fakeCtx";

describe("shade", () => {
  it("assombrit et éclaircit en bornant", () => {
    expect(shade("#ffffff", 0.5)).toBe("#808080");
    expect(shade("#102030", 2)).toBe("#204060");
    expect(shade("#ff0000", 2)).toBe("#ff0000");
    expect(shade("#000000", 0.5)).toBe("#000000");
  });
});

describe("rr", () => {
  it("r=3 sur 11×11 : 1re ligne 5 px, 2e 9 px", () => {
    const { g, rects } = fakeCtx();
    rr(g, 0, 0, 11, 11, 3);
    const r = rects();
    expect(r[0]).toEqual(["fillRect", 3, 0, 5, 1]);
    expect(r[1]).toEqual(["fillRect", 1, 1, 9, 1]);
    expect(r[2]).toEqual(["fillRect", 1, 2, 9, 1]);
  });
  it("mode t n'arrondit que le haut, b que le bas", () => {
    const t = fakeCtx();
    rr(t.g, 0, 0, 11, 11, 3, "t");
    expect(t.rects().at(-1)).toEqual(["fillRect", 0, 3, 11, 8]);
    const b = fakeCtx();
    rr(b.g, 0, 0, 11, 11, 3, "b");
    expect(b.rects()[0]).toEqual(["fillRect", 3, 10, 5, 1]);
    expect(b.rects().at(-1)).toEqual(["fillRect", 0, 0, 11, 8]);
  });
  it("r=0 ou zone trop petite : simple fillRect", () => {
    for (const [w, h, r] of [
      [11, 11, 0],
      [2, 11, 3],
      [11, 2, 3],
    ]) {
      const { g, rects } = fakeCtx();
      rr(g, 1, 2, w, h, r);
      expect(rects()).toEqual([["fillRect", 1, 2, w, h]]);
    }
  });
});

describe("poly", () => {
  it("arrondit les sommets à entier + 0.5", () => {
    const { g, calls } = fakeCtx();
    poly(
      g,
      [
        [1.2, 2.7],
        [4, 5],
        [0, 9],
      ],
      "#111111",
      "#222222",
    );
    expect(calls.slice(0, 4)).toEqual([
      ["beginPath"],
      ["moveTo", 1.5, 3.5],
      ["lineTo", 4.5, 5.5],
      ["lineTo", 0.5, 9.5],
    ]);
    expect(calls.map((c) => c[0]).slice(4)).toEqual([
      "closePath",
      "fill",
      "stroke",
    ]);
  });
  it("sans fill ni stroke : pas de remplissage", () => {
    const { g, calls } = fakeCtx();
    poly(g, [
      [0, 0],
      [1, 1],
    ]);
    expect(calls.map((c) => c[0])).not.toContain("fill");
    expect(calls.map((c) => c[0])).not.toContain("stroke");
  });
});

describe("bx", () => {
  it("dessine gauche, droite, dessus avec les teintes", () => {
    const { g, calls } = fakeCtx();
    bx(g, 1, 1, 2, 2, 10, 0, "#c8c8c8");
    const fills = calls.filter((c) => c[0] === "fill").map((c) => c[1]);
    expect(fills).toEqual([
      shade("#c8c8c8", 0.84),
      shade("#c8c8c8", 0.68),
      "#c8c8c8",
    ]);
    const strokes = calls.filter((c) => c[0] === "stroke").map((c) => c[1]);
    expect(strokes).toEqual(Array(3).fill(shade("#c8c8c8", 0.5)));
  });
  it("opt surcharge t, l, r, ol ; ol null supprime le contour", () => {
    const { g, calls } = fakeCtx();
    bx(g, 0, 0, 1, 1, 4, 2, "#808080", {
      t: "#aaa",
      l: "#bbb",
      r: "#ccc",
      ol: null,
    });
    expect(calls.filter((c) => c[0] === "fill").map((c) => c[1])).toEqual([
      "#bbb",
      "#ccc",
      "#aaa",
    ]);
    expect(calls.some((c) => c[0] === "stroke")).toBe(false);
  });
  it("le dessus est relevé de h+z", () => {
    const { g, calls } = fakeCtx();
    bx(g, 0, 0, 1, 1, 10, 3, "#808080");
    const [x, y] = P(0, 0);
    expect(calls.filter((c) => c[0] === "moveTo").at(-1)).toEqual([
      "moveTo",
      x + 0.5,
      y - 13 + 0.5,
    ]);
  });
});

describe("faces", () => {
  it("FL : origine P(x,y) relevée de z, pente +1", () => {
    const [px, py] = P(2, 3);
    expect(FL(2, 3, 2.5, 4)).toEqual({ X: px, Y: py - 4, s: 1, len: 30 });
  });
  it("FR : origine P(x,y+d), pente −1", () => {
    const [px, py] = P(2, 5);
    expect(FR(2, 3, 2, 4)).toEqual({ X: px, Y: py - 4, s: -1, len: 24 });
  });
  it("fr remplit colonne par colonne en suivant la pente", () => {
    const { g, rects } = fakeCtx();
    fr(g, { X: 100, Y: 50, s: 1, len: 12 }, 0, 2, 4, 3, "#f00");
    expect(g.fillStyle).toBe("#f00");
    expect(rects()).toEqual([
      ["fillRect", 100, 46, 1, 3],
      ["fillRect", 101, 46, 1, 3],
      ["fillRect", 102, 47, 1, 3],
      ["fillRect", 103, 47, 1, 3],
    ]);
  });
});
