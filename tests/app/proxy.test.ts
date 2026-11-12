import { describe, expect, it } from "vitest";
import { isPublicPath } from "@/proxy";

describe("isPublicPath", () => {
  it("protects the office", () => {
    expect(isPublicPath("/")).toBe(false);
    expect(isPublicPath("/loginx")).toBe(false);
    expect(isPublicPath("/autre")).toBe(false);
  });
  it("lets login, assets and favicon through", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/_next/static/a.js")).toBe(true);
    expect(isPublicPath("/logos/figma.svg")).toBe(true);
    expect(isPublicPath("/favicon.ico")).toBe(true);
  });
});
