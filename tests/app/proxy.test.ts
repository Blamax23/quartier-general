import { describe, expect, it } from "vitest";
import { isPublicPath, shouldRedirect } from "@/proxy";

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

describe("shouldRedirect", () => {
  const none = new Headers();
  const action = new Headers({ "Next-Action": "abc123" });

  it("sends a signed-out visitor to /login", () => {
    expect(shouldRedirect("/", false, none)).toBe("/login");
  });
  it("lets public paths through without a session", () => {
    expect(shouldRedirect("/login", false, none)).toBeNull();
    expect(shouldRedirect("/logos/figma.svg", false, none)).toBeNull();
  });
  it("lets server actions through so an expired session gets its own 401", () => {
    expect(shouldRedirect("/", false, action)).toBeNull();
    expect(shouldRedirect("/", false, new Headers({ "next-action": "x" }))).toBeNull();
  });
  it("sends a signed-in user away from /login and lets them use the office", () => {
    expect(shouldRedirect("/login", true, none)).toBe("/");
    expect(shouldRedirect("/", true, none)).toBeNull();
    expect(shouldRedirect("/", true, action)).toBeNull();
  });
});
