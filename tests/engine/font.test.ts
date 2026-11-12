import { describe, expect, it } from "vitest";
import { drawText, glyph, textWidth } from "@/engine/font";
import { fakeCtx } from "./fakeCtx";

describe("font", () => {
  it("every French letter has a glyph", () => {
    for (const ch of "ABCDEFGHIJKLMNOPQRSTUVWXYZÀÂÇÉÈÊËÎÏÔÛÙ0123456789·:!?'-.,/€+%>()") {
      expect(glyph(ch), ch).not.toBeNull();
    }
  });
  it("caractère inconnu : null", () => {
    expect(glyph("~")).toBeNull();
  });
  it("É = E + pixel d'accent à y=-2 ; Ç = C + cédille à y=5", () => {
    const e = glyph("E")!;
    expect(glyph("É")).toEqual([...e, [2, -2]]);
    expect(glyph("Ç")).toContainEqual([1, 5]);
  });
  it("textWidth vaut 4 × scale par caractère", () => {
    expect(textWidth("STUDIO WEB")).toBe(40);
    expect(textWidth("AB", 2)).toBe(16);
  });
  it("drawText met en majuscules, saute les inconnus et renvoie la largeur", () => {
    const a = fakeCtx();
    expect(drawText(a.g, 0, 0, "i", "#fff")).toBe(4);
    const b = fakeCtx();
    drawText(b.g, 0, 0, "I", "#fff");
    expect(a.rects()).toEqual(b.rects());
    const c = fakeCtx();
    expect(drawText(c.g, 0, 0, "~", "#fff")).toBe(4);
    expect(c.rects()).toEqual([]);
  });
  it("drawText applique l'échelle et la position", () => {
    const { g, rects } = fakeCtx();
    drawText(g, 10, 20, "-", "#000", 2);
    expect(rects()).toEqual([
      ["fillRect", 10, 24, 2, 2],
      ["fillRect", 12, 24, 2, 2],
      ["fillRect", 14, 24, 2, 2],
    ]);
  });
});
