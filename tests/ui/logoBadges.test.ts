import { describe, expect, it } from "vitest";
import { sizedSvg } from "@/ui/logoBadges";

describe("sizedSvg", () => {
  it("adds an intrinsic size from the viewBox", () => {
    const r = sizedSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 384"><path/></svg>');
    expect(r.w).toBe(256);
    expect(r.h).toBe(384);
    expect(r.svg.startsWith('<svg width="256" height="384" xmlns=')).toBe(true);
  });
  it("leaves a sized svg alone", () => {
    const src = '<svg width="10" height="10" viewBox="0 0 20 20"></svg>';
    expect(sizedSvg(src).svg).toBe(src);
  });
});
