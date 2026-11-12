import { describe, expect, it } from "vitest";
import { MIN_H, MIN_W, clientToScene, fitCanvas, modeForHour, officeViewport } from "@/engine/fit";

describe("fitCanvas", () => {
  /** Le rendu affiché couvre exactement W × H px CSS (à 1 px près). */
  const covers = (f: ReturnType<typeof fitCanvas>, W: number, H: number) => {
    expect(Math.abs(f.cw * f.scale - W)).toBeLessThanOrEqual(1);
    expect(Math.abs(f.ch * f.scale - H)).toBeLessThanOrEqual(1.5);
  };

  it("1080p at dpr 1: integer ×2, canvas 960 × 540", () => {
    const f = fitCanvas(1920, 1080, 1);
    expect(f).toMatchObject({ cw: 960, ch: 540, scale: 2, offX: 0, offY: 0 });
  });

  it("4K at dpr 1: integer ×4", () => {
    const f = fitCanvas(3840, 2160, 1);
    expect(f).toMatchObject({ cw: 960, ch: 540, scale: 4 });
    expect(f.scale * 1).toBe(4);
  });

  it("1440 × 900 at dpr 2: integer ×3 device pixels, canvas 960 × 600", () => {
    const f = fitCanvas(1440, 900, 2);
    expect(f.cw).toBe(960);
    expect(f.ch).toBe(600);
    // 1,5 px CSS par pixel de canvas = 3 pixels physiques
    expect(f.scale).toBe(1.5);
    expect(f.scale * 2).toBe(3);
    expect(f.offX).toBe(0);
    expect(f.offY).toBe(44);
    covers(f, 1440, 900);
  });

  it("windows 125 % on a 1080p screen (1536 × 864 at dpr 1.25) stays ×2", () => {
    const f = fitCanvas(1536, 864, 1.25);
    expect([f.cw, f.ch]).toEqual([960, 540]);
    expect(f.scale * 1.25).toBeCloseTo(2, 9);
  });

  it("1280 × 720 at dpr 1 falls back to the fractional fit (≥ 1024 × 620)", () => {
    const f = fitCanvas(1280, 720, 1);
    expect(f.cw).toBeGreaterThanOrEqual(1024);
    expect(f.ch).toBeGreaterThanOrEqual(620);
    expect(f.offY).toBe(Math.round((f.ch - 540) / 2) + 14);
    covers(f, 1280, 720);
  });

  it("fills ultrawide and narrow", () => {
    const wide = fitCanvas(3440, 1440, 1);
    // ×2 entier : la scène s'allonge en largeur
    expect(wide.scale).toBe(2);
    expect(wide.ch).toBe(720);
    expect(wide.cw).toBe(1720);
    covers(wide, 3440, 1440);

    const narrow = fitCanvas(800, 600, 1);
    expect(narrow.cw).toBe(1024);
    covers(narrow, 800, 600);
  });

  it("always holds the whole 960 × 540 scene, and the building stays inside", () => {
    for (const [W, H, dpr] of [
      [320, 200, 1], [1024, 620, 1], [1920, 1080, 1], [600, 1400, 1], [5120, 1440, 1],
      [1920, 970, 1], [1440, 900, 2], [2560, 1080, 1], [1920, 1200, 1], [1366, 768, 1.5],
    ]) {
      const f = fitCanvas(W, H, dpr);
      expect(f.cw).toBeGreaterThanOrEqual(960);
      expect(f.ch).toBeGreaterThanOrEqual(540);
      expect(f.offX).toBeGreaterThanOrEqual(0);
      expect(f.offY).toBeGreaterThanOrEqual(0);
      expect(f.offX + 960).toBeLessThanOrEqual(f.cw);
      expect(f.offY + 540).toBeLessThanOrEqual(f.ch);
      covers(f, W, H);
    }
  });

  it("keeps the 1024 × 620 minimum in the fractional fallback", () => {
    expect(MIN_W).toBe(1024);
    expect(MIN_H).toBe(620);
    for (const [W, H] of [[320, 200], [1024, 620], [600, 1400], [1280, 720]]) {
      const f = fitCanvas(W, H, 1);
      expect(f.cw).toBeGreaterThanOrEqual(1024);
      expect(f.ch).toBeGreaterThanOrEqual(620);
    }
  });

  it("centres the 960 × 540 scene", () => {
    const m = fitCanvas(1024, 620, 1);
    expect(m).toEqual({ cw: 1024, ch: 620, scale: 1, offX: 32, offY: 54 });
    const big = fitCanvas(2048, 1240, 1);
    expect(big).toEqual({ cw: 1024, ch: 620, scale: 2, offX: 32, offY: 54 });
  });

  it("defaults to dpr 1 and survives a zero-sized container or a bogus dpr", () => {
    expect(fitCanvas(1920, 1080)).toEqual(fitCanvas(1920, 1080, 1));
    expect(fitCanvas(1920, 1080, 0)).toEqual(fitCanvas(1920, 1080, 1));
    expect(fitCanvas(1920, 1080, Number.NaN)).toEqual(fitCanvas(1920, 1080, 1));
    const f = fitCanvas(0, 0);
    expect(f.cw).toBe(1024);
    expect(f.ch).toBe(620);
    expect(Number.isFinite(f.scale) && f.scale > 0).toBe(true);
  });
});

describe("officeViewport", () => {
  it("fills the window below the office's top offset, with a minimum height", () => {
    expect(officeViewport({ containerWidth: 1920, innerWidth: 1920, innerHeight: 970, top: 0 })).toEqual({ W: 1920, H: 970 });
    expect(officeViewport({ containerWidth: 1900, innerWidth: 1920, innerHeight: 970, top: 70 })).toEqual({ W: 1900, H: 900 });
    expect(officeViewport({ containerWidth: 1280, innerWidth: 1280, innerHeight: 400, top: 0 })).toEqual({ W: 1280, H: 480 });
    expect(officeViewport({ containerWidth: 1280, innerWidth: 1280, innerHeight: 900, top: 0, minH: 600 }).H).toBe(900);
    expect(officeViewport({ containerWidth: 1280, innerWidth: 1280, innerHeight: 500, top: 0, minH: 600 }).H).toBe(600);
  });

  it("falls back to the window width when the container is not measured yet", () => {
    expect(officeViewport({ containerWidth: 0, innerWidth: 1440, innerHeight: 900, top: 0 })).toEqual({ W: 1440, H: 900 });
  });

  it("the 1920 × 970 window keeps the whole office (and its bottom controls) on screen", () => {
    const v = officeViewport({ containerWidth: 1920, innerWidth: 1920, innerHeight: 970, top: 0 });
    const f = fitCanvas(v.W, v.H, 1);
    expect(f.ch * f.scale).toBeLessThanOrEqual(970 + 1);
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
    const f = fitCanvas(2048, 1240, 1);
    const rect = { left: 10, top: 20, width: 2048, height: 1240 };
    // le point de scène (100, 50) est au pixel canvas (100+offX, 50+offY), soit ×2 à l'écran
    const cx = 10 + (100 + f.offX) * f.scale;
    const cy = 20 + (50 + f.offY) * f.scale;
    const [x, y] = clientToScene(cx, cy, rect, f);
    expect(x).toBeCloseTo(100, 6);
    expect(y).toBeCloseTo(50, 6);
  });
});
