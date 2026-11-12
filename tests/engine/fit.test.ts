import { describe, expect, it } from "vitest";
import { MIN_H, MIN_W, clientToScene, fitCanvas, modeForHour } from "@/engine/fit";

describe("fitCanvas", () => {
  it("fitCanvas fills ultrawide and narrow", () => {
    const wide = fitCanvas(3440, 1440);
    expect(wide.ch).toBe(620);
    expect(wide.cw).toBeGreaterThanOrEqual(1480);
    expect(Math.abs(wide.cw * wide.scale - 3440)).toBeLessThanOrEqual(1);
    expect(Math.abs(wide.ch * wide.scale - 1440)).toBeLessThanOrEqual(1);

    const narrow = fitCanvas(800, 600);
    expect(narrow.cw).toBe(1024);
    expect(Math.abs(narrow.cw * narrow.scale - 800)).toBeLessThanOrEqual(1);
    expect(Math.abs(narrow.ch * narrow.scale - 600)).toBeLessThanOrEqual(1);
  });

  it("never goes below 1024 × 620", () => {
    expect(MIN_W).toBe(1024);
    expect(MIN_H).toBe(620);
    for (const [W, H] of [[320, 200], [1024, 620], [1920, 1080], [600, 1400], [5120, 1440]]) {
      const f = fitCanvas(W, H);
      expect(f.cw).toBeGreaterThanOrEqual(1024);
      expect(f.ch).toBeGreaterThanOrEqual(620);
    }
  });

  it("centres the 960 × 540 scene", () => {
    const f = fitCanvas(1920, 1080);
    expect(f.offX).toBe(Math.round((f.cw - 960) / 2));
    expect(f.offY).toBe(Math.round((f.ch - 540) / 2) + 14);
    const m = fitCanvas(1024, 620);
    expect(m).toEqual({ cw: 1024, ch: 620, scale: 1, offX: 32, offY: 54 });
  });

  it("survives a zero-sized container", () => {
    const f = fitCanvas(0, 0);
    expect(f.cw).toBe(1024);
    expect(f.ch).toBe(620);
    expect(Number.isFinite(f.scale) && f.scale > 0).toBe(true);
  });
});

describe("modeForHour", () => {
  it("maps hours to ambiances", () => {
    expect(modeForHour(5)).toBe("nuit");
    expect(modeForHour(22)).toBe("nuit");
    expect(modeForHour(0)).toBe("nuit");
    expect(modeForHour(6)).toBe("matin");
    expect(modeForHour(9)).toBe("matin");
    expect(modeForHour(10)).toBe("jour");
    expect(modeForHour(17)).toBe("jour");
    expect(modeForHour(18)).toBe("soir");
    expect(modeForHour(21)).toBe("soir");
  });
});

describe("clientToScene", () => {
  it("maps client coordinates through the bounding rect, canvas size and offsets", () => {
    const f = fitCanvas(2048, 1240);
    const rect = { left: 10, top: 20, width: 2048, height: 1240 };
    // le point de scène (100, 50) est au pixel canvas (100+offX, 50+offY), soit ×2 à l'écran
    const cx = 10 + (100 + f.offX) * f.scale;
    const cy = 20 + (50 + f.offY) * f.scale;
    const [x, y] = clientToScene(cx, cy, rect, f);
    expect(x).toBeCloseTo(100, 6);
    expect(y).toBeCloseTo(50, 6);
  });
});
