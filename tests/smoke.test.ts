import { describe, expect, it } from "vitest";

describe("socle", () => {
  it("additionne et démarre dans jsdom", () => {
    expect(1 + 1).toBe(2);
    expect(typeof document).toBe("object");
    expect(document.createElement("canvas")).toBeInstanceOf(HTMLElement);
  });
});
