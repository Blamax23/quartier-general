import { describe, expect, it } from "vitest";
import { validateName } from "@/data/names";
import { glyph } from "@/engine/font";

describe("validateName", () => {
  it("accepts accents, hyphen and apostrophes", () => {
    for (const n of ["Zoé", "Jean-Éric", "N’Golo", "O'Neil"]) {
      expect(validateName(n, [])).toEqual({ ok: true, value: n });
    }
  });
  it("cleans extra spaces", () => {
    expect(validateName("  Jean   Luc ", [])).toEqual({ ok: true, value: "Jean Luc" });
  });
  it("rejects emoji, empty, too long and duplicates", () => {
    expect(validateName("🚗Max", []).ok).toBe(false);
    expect(validateName("", []).ok).toBe(false);
    expect(validateName("   ", []).ok).toBe(false);
    expect(validateName("a".repeat(17), []).ok).toBe(false);
    expect(validateName("a".repeat(16), []).ok).toBe(true);
    const dup = validateName("léa", ["Léa"]);
    expect(dup.ok).toBe(false);
  });
  it("only accepts letters the pixel font can draw", () => {
    for (const n of ["Jürgen", "Æsa", "Øyvind", "Ñico", "Straße", "Łukasz", "Zoé😀", "Jean_Luc", "Max2", "Ÿves"]) {
      expect(validateName(n, []).ok, n).toBe(false);
    }
    for (const n of ["ÀÂÉÈÊËÎÏÔÛÙÇ", "àâéèêëîïôûùç", "Éléonore-Maëlys"]) {
      expect(validateName(n, []).ok, n).toBe(true);
    }
  });
  it("every accepted letter has a glyph in the pixel font", () => {
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzÀÂÉÈÊËÎÏÔÛÙÇàâéèêëîïôûùç";
    for (const ch of letters) {
      expect(validateName(ch, []).ok, ch).toBe(true);
      expect(glyph(ch.toUpperCase()), ch).not.toBeNull();
    }
  });
  it("normalises to NFC before checking length, letters and uniqueness", () => {
    const decomposed = "Zoe\u0301"; // e + accent aigu combinant
    expect(validateName(decomposed, [])).toEqual({ ok: true, value: "Zoé" });
    expect(validateName(decomposed, ["zoé"]).ok).toBe(false);
    expect(validateName("Zoé", ["ZOE\u0301"]).ok).toBe(false);
    // 16 lettres une fois composées
    expect(validateName("E\u0301".repeat(16), []).ok).toBe(true);
  });
});
