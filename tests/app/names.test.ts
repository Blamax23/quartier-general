import { describe, expect, it } from "vitest";
import { validateName } from "@/data/names";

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
});
