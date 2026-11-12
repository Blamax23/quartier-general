import { describe, expect, it } from "vitest";
import { AGENTS, type Look } from "@/data/agents";
import type { Facing } from "@/data/rooms";
import { HAIR_STYLES, avatarParts, drawAvatar, type Part } from "@/engine/avatar";
import { fakeCtx } from "./fakeCtx";

const base: Look = {
  hair: "short",
  hairColor: "#3a2416",
  skin: "#f1c7a3",
  shirt: "#c0392b",
  pants: "#2f3552",
  extras: {},
};
const kinds = (ps: Part[]) => ps.map((p) => p.kind);
const DIRS: Facing[] = ["N", "S", "E", "W"];

describe("avatarParts", () => {
  it("lists the nine hair styles", () => {
    expect(HAIR_STYLES).toEqual(["short", "long", "bun", "pony", "curly", "bob", "bald", "cap", "beanie"]);
  });

  it("has no eyes in back view (N and W), eyes in front view (S and E)", () => {
    for (const hair of HAIR_STYLES) {
      const look = { ...base, hair, extras: { glasses: true, beard: true } as const };
      expect(kinds(avatarParts(look, "N", "stand", null))).not.toContain("eyes");
      expect(kinds(avatarParts(look, "W", "walk", null))).not.toContain("eyes");
      expect(kinds(avatarParts(look, "S", "stand", null))).toContain("eyes");
      expect(kinds(avatarParts(look, "E", "sit", null))).toContain("eyes");
    }
  });

  it("has no legs when seated, legs otherwise", () => {
    for (const d of DIRS) {
      expect(kinds(avatarParts(base, d, "sit", null))).not.toContain("leg");
      expect(kinds(avatarParts(base, d, "stand", null))).toContain("leg");
      expect(kinds(avatarParts(base, d, "walk", null))).toContain("leg");
    }
  });

  it("jacket adds a white stripe", () => {
    const plain = avatarParts(base, "S", "stand", null);
    expect(plain.some((p) => p.kind === "jacket")).toBe(false);
    const jk = avatarParts({ ...base, extras: { jacket: true } }, "S", "stand", null);
    const stripes = jk.filter((p) => p.kind === "jacket");
    expect(stripes.length).toBeGreaterThan(0);
    expect(stripes.every((p) => p.color === "#ffffff")).toBe(true);
  });

  it("seated shifts the body down by 3 px", () => {
    const head = (pose: "sit" | "stand") => avatarParts(base, "S", pose, null).find((p) => p.kind === "head")!;
    expect(head("sit").y - head("stand").y).toBe(3);
  });

  it("mirrors S and W around x = 0", () => {
    const e = avatarParts(base, "E", "stand", null).find((p) => p.kind === "head")!;
    const s = avatarParts(base, "S", "stand", null).find((p) => p.kind === "head")!;
    expect(s.x).toBe(-(e.x + e.w));
  });

  it("alternates legs while walking", () => {
    const legs = (ph: 0 | 1) => avatarParts(base, "E", "walk", null, ph).filter((p) => p.kind === "leg").map((p) => p.y);
    expect(legs(0)).not.toEqual(legs(1));
  });

  it("draws held items: front shows mug, paper; back still shows the camera bag", () => {
    expect(kinds(avatarParts(base, "S", "walk", "mug"))).toContain("mug");
    expect(kinds(avatarParts(base, "E", "walk", "paper"))).toContain("paper");
    expect(kinds(avatarParts(base, "N", "walk", "cam"))).toContain("cam");
    expect(kinds(avatarParts(base, "W", "walk", "folder"))).toContain("folder");
    expect(kinds(avatarParts(base, "N", "walk", "mug"))).not.toContain("mug");
  });

  it("uses cap and beanie colours, with a fallback", () => {
    const cap = avatarParts({ ...base, hair: "cap", extras: { cap: "#e05a4f" } }, "S", "stand", null);
    expect(cap.some((p) => p.kind === "cap" && p.color === "#e05a4f")).toBe(true);
    const bare = avatarParts({ ...base, hair: "beanie", extras: {} }, "N", "stand", null);
    expect(bare.some((p) => p.kind === "beanie" && /^#[0-9a-f]{6}$/.test(p.color))).toBe(true);
  });

  it("is pure and well-formed for every default look", () => {
    for (const a of AGENTS)
      for (const d of DIRS)
        for (const pose of ["sit", "stand", "walk"] as const) {
          const p1 = avatarParts(a.look, d, pose, "folder");
          expect(avatarParts(a.look, d, pose, "folder")).toEqual(p1);
          for (const p of p1) {
            expect(Number.isInteger(p.x) && Number.isInteger(p.y)).toBe(true);
            expect(p.w).toBeGreaterThan(0);
            expect(p.h).toBeGreaterThan(0);
            expect(p.color).toMatch(/^#[0-9a-f]{6}$/);
          }
        }
  });
});

describe("drawAvatar", () => {
  it("draws outlines first, then fills, at the given origin", () => {
    const { g, rects } = fakeCtx();
    const parts = avatarParts(base, "S", "stand", null);
    drawAvatar(g, parts, 100, 200);
    const r = rects();
    expect(r.length).toBeGreaterThan(parts.length);
    // tout est au voisinage du point d'ancrage (sprite ±8 px, −38..+2 px)
    for (const [, x, y] of r as [string, number, number][]) {
      expect(x).toBeGreaterThanOrEqual(100 - 10);
      expect(x).toBeLessThanOrEqual(100 + 10);
      expect(y).toBeGreaterThanOrEqual(200 - 40);
      expect(y).toBeLessThanOrEqual(200 + 3);
    }
  });
});
