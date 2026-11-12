// @vitest-environment node
import { canvasAvailable, createCanvas, SKIP_REASON } from "./nodeCanvas";
import { describe, expect, it, vi } from "vitest";
import { AGENTS, type AgentId } from "@/data/agents";
import { P } from "@/engine/iso";
import { createRenderer, hitAgent, imageReady, robotX, splitBubble, type RendererOptions } from "@/engine/renderer";
import { makeCanvas, setCanvasFactory } from "@/engine/sprites";
import type { Mode, World } from "@/engine/world";
import type { AgentState, OfficeSource, OfficeWorld } from "@/sim/source";

if (canvasAvailable) setCanvasFactory((w, h) => createCanvas(w, h) as unknown as HTMLCanvasElement);

function agent(id: AgentId, x: number, y: number, extra: Partial<AgentState> = {}): AgentState {
  return {
    id, x, y, dir: "S", pose: "stand", state: "walk", hidden: false, hold: null,
    bubble: "", activity: "", flashColor: null, flashUntil: 0, ...extra,
  };
}

describe.skipIf(!canvasAvailable)("hitAgent", () => {
  it("finds the visible agent whose box (±8, −38..+2) holds the point", () => {
    const a = agent("lucas", 10, 10);
    const [X, Y] = P(10, 10);
    expect(hitAgent([a], X, Y - 20)).toBe("lucas");
    expect(hitAgent([a], X + 7.9, Y + 1.9)).toBe("lucas");
    expect(hitAgent([a], X + 8.1, Y - 20)).toBeNull();
    expect(hitAgent([a], X, Y - 38.1)).toBeNull();
    expect(hitAgent([{ ...a, hidden: true }], X, Y - 20)).toBeNull();
  });

  it("prefers the agent whose feet are nearest the point", () => {
    const far = agent("tom", 10, 10);
    const near = agent("enzo", 10.5, 10.5); // même X écran, 6 px plus bas
    const [X, Y] = P(10.5, 10.5);
    expect(hitAgent([far, near], X, Y - 1)).toBe("enzo");
    expect(hitAgent([near, far], X, Y - 12)).toBe("tom");
  });
});

describe.skipIf(!canvasAvailable)("splitBubble", () => {
  it("splits a leading emoji (with variation selector) from the pixel-font text", () => {
    expect(splitBubble("☕")).toEqual({ emoji: "☕", text: "" });
    expect(splitBubble("🖨️ Impression")).toEqual({ emoji: "🖨️", text: "Impression" });
    expect(splitBubble("Best-of en ligne !")).toEqual({ emoji: "", text: "Best-of en ligne !" });
  });
});

describe.skipIf(!canvasAvailable)("robotX", () => {
  it("shuttles along the hall between 1.5 and 46.5 at 1.3 tile/s", () => {
    let prev = robotX(0);
    for (let t = 0.1; t < 200; t += 0.1) {
      const x = robotX(t);
      expect(x).toBeGreaterThanOrEqual(1.5);
      expect(x).toBeLessThanOrEqual(46.5);
      expect(Math.abs(x - prev)).toBeLessThanOrEqual(1.3 * 0.1 + 1e-9);
      prev = x;
    }
  });
});

function fakeWorld() {
  return {
    sprites: [],
    lights: [{ x: 100, y: 100, r: 10, color: "#ffd27f", on: () => true }],
    glowPoints: new Map(),
    deskOf: () => [0, 0, 1, 1],
    staticLayer: vi.fn<(m: Mode) => HTMLCanvasElement>(() => makeCanvas(960, 540)),
  } satisfies World;
}

function fakeSource(agents: AgentState[]) {
  const w: OfficeWorld = { cafe: true, micro: false, print: false, frigo: false, wc: false, away: true, car: { dx: -2, state: "out" } };
  return {
    start() {}, stop() {}, step: vi.fn<(dt: number) => void>(), agents: () => agents, world: () => w, onEvent: () => () => {},
  } satisfies OfficeSource;
}

function setup(opts: RendererOptions = {}) {
  const c = createCanvas(10, 10) as unknown as HTMLCanvasElement & { style: Record<string, string> };
  Object.assign(c, { style: {} });
  let rect = { left: 0, top: 0, width: 1024, height: 620 };
  (c as unknown as { getBoundingClientRect: () => typeof rect }).getBoundingClientRect = () => rect;
  const cbs: FrameRequestCallback[] = [];
  const raf = vi.fn((cb: FrameRequestCallback) => cbs.push(cb));
  const cancelRaf = vi.fn();
  const world = fakeWorld();
  const agents = [
    agent("lucas", 10, 10, { bubble: "☕ Pause", hold: "mug" }),
    agent("nina", 3.2, 10.3, { pose: "sit", state: "desk", dir: "N", flashColor: "#ffb347", flashUntil: 99 }),
    agent("zoe", 25, 4, { watering: true, state: "stay" }),
  ];
  const source = fakeSource(agents);
  const look = (id: AgentId) => AGENTS.find((a) => a.id === id)!.look;
  const r = createRenderer(c, world, source, look, (id) => id.toUpperCase(), {
    usersOf: () => ["lucas"],
    logoImage: () => null,
    raf,
    cancelRaf,
    now: () => new Date(2026, 10, 12, 23, 0),
    ...opts,
  });
  const tick = (ms: number) => cbs.shift()!(ms);
  return { c, r, cbs, raf, cancelRaf, world, source, tick, setRect: (v: typeof rect) => (rect = v) };
}

describe.skipIf(!canvasAvailable)("createRenderer", () => {
  it("sizes the canvas with fitCanvas and exposes the layout", () => {
    const { c, r } = setup();
    r.resize(2048, 1240, 1);
    expect(c.width).toBe(1024);
    expect(c.height).toBe(620);
    expect(c.style.width).toBe("2048px");
    expect(c.style.height).toBe("1240px");
    expect(r.layout()).toEqual({ scale: 2, offX: 32, offY: 54, cw: 1024, ch: 620 });
    r.resize(3440, 1440, 1);
    expect(r.layout().ch).toBe(720);
    expect(r.layout().cw).toBe(1720);
  });

  it("keeps whole device pixels: 1080p dpr 1 → ×2, 1440 × 900 dpr 2 → ×3", () => {
    const { c, r } = setup();
    r.resize(1920, 1080, 1);
    expect([c.width, c.height]).toEqual([960, 540]);
    expect([c.style.width, c.style.height]).toEqual(["1920px", "1080px"]);
    expect(r.layout()).toEqual({ scale: 2, offX: 0, offY: 0, cw: 960, ch: 540 });
    r.resize(1440, 900, 2);
    expect([c.width, c.height]).toEqual([960, 600]);
    expect([c.style.width, c.style.height]).toEqual(["1440px", "900px"]);
    // layout().scale reste en px CSS par pixel de canvas (enseignes HTML)
    expect(r.layout()).toEqual({ scale: 1.5, offX: 0, offY: 44, cw: 960, ch: 600 });
  });

  it("steps the source, draws frames in every mode and rebuilds the static layer on mode change", () => {
    const { r, tick, source, world } = setup();
    r.resize(1024, 620, 1);
    r.setSelected("lucas");
    r.setHover("nina");
    r.setToolHighlight("google-drive");
    r.pulseRoom("derush");
    tick(1000);
    tick(1016);
    expect(source.step).toHaveBeenCalled();
    const dt = source.step.mock.calls.at(-1)![0] as number;
    expect(dt).toBeCloseTo(0.016, 3);
    // horloge injectée à 23 h : auto → nuit
    expect(world.staticLayer).toHaveBeenLastCalledWith("nuit");
    for (const m of ["matin", "jour", "soir"] as const) {
      r.setMode(m);
      tick(1032);
      expect(world.staticLayer).toHaveBeenLastCalledWith(m);
    }
  });

  it("hitTest maps client coordinates to the nearest agent", () => {
    const { r, setRect, tick } = setup();
    r.resize(1440, 900, 2);
    setRect({ left: 50, top: 30, width: 1440, height: 900 });
    tick(0);
    const { scale, offX, offY } = r.layout();
    const [X, Y] = P(10, 10);
    expect(r.hitTest(50 + (X + offX) * scale, 30 + (Y - 15 + offY) * scale)).toBe("lucas");
    expect(r.hitTest(50, 30)).toBeNull();
  });

  it("destroy cancels the loop", () => {
    const { r, raf, cancelRaf, tick } = setup();
    tick(0);
    const n = raf.mock.calls.length;
    r.destroy();
    expect(cancelRaf).toHaveBeenCalled();
    expect(raf.mock.calls.length).toBe(n);
  });
});

describe.skipIf(!canvasAvailable)("render loop resilience", () => {
  it("keeps the loop alive when step throws, and draws on the next tick", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { tick, cbs, source, world } = setup();
      source.step.mockImplementationOnce(() => {
        throw new Error("boom");
      });
      tick(0);
      expect(err).toHaveBeenCalledTimes(1);
      expect(cbs.length).toBe(1);
      const drawn = world.staticLayer.mock.calls.length;
      tick(16);
      expect(source.step).toHaveBeenCalledTimes(2);
      expect(world.staticLayer.mock.calls.length).toBe(drawn + 1);
      expect(cbs.length).toBe(1);
    } finally {
      err.mockRestore();
    }
  });

  it("keeps the loop alive when draw throws", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { tick, cbs, world } = setup();
      world.staticLayer.mockImplementationOnce(() => {
        throw new Error("draw");
      });
      tick(0);
      expect(err).toHaveBeenCalledTimes(1);
      expect(cbs.length).toBe(1);
      tick(16);
      expect(err).toHaveBeenCalledTimes(1);
      expect(cbs.length).toBe(1);
    } finally {
      err.mockRestore();
    }
  });

  it("a throwing draw step inside save()/restore() never leaks the state stack", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { c, tick, world } = setup();
      const g = c.getContext("2d")!;
      const save = vi.spyOn(g, "save");
      const restore = vi.spyOn(g, "restore");
      // nuit (23 h) : les halos sont dessinés entre save() et restore()
      world.lights[0].on = vi.fn(() => {
        throw new Error("lamp");
      });
      tick(0);
      expect(err).toHaveBeenCalledTimes(1);
      expect(save.mock.calls.length).toBeGreaterThan(0);
      expect(restore.mock.calls.length).toBe(save.mock.calls.length);
      expect(g.globalCompositeOperation).toBe("source-over");
      expect(g.globalAlpha).toBe(1);
    } finally {
      err.mockRestore();
    }
  });

  it("reports repeated errors at most once every 5 s", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { tick, source } = setup();
      source.step.mockImplementation(() => {
        throw new Error("again");
      });
      for (const ms of [0, 16, 32, 4000]) tick(ms);
      expect(err).toHaveBeenCalledTimes(1);
      tick(5001);
      expect(err).toHaveBeenCalledTimes(2);
    } finally {
      err.mockRestore();
    }
  });

  it("falls back to the dot for a logo that is not loaded", () => {
    expect(imageReady({ complete: false, naturalWidth: 0 } as unknown as CanvasImageSource)).toBe(false);
    expect(imageReady({ complete: true, naturalWidth: 0 } as unknown as CanvasImageSource)).toBe(false);
    expect(imageReady({ complete: true, naturalWidth: 32 } as unknown as CanvasImageSource)).toBe(true);
    expect(imageReady(createCanvas(9, 9) as unknown as CanvasImageSource)).toBe(true);
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const broken = { complete: false, naturalWidth: 0 } as unknown as CanvasImageSource;
      const { r, tick } = setup({ logoImage: () => broken });
      r.setToolHighlight("google-drive");
      tick(0);
      tick(16);
      expect(err).not.toHaveBeenCalled();
    } finally {
      err.mockRestore();
    }
  });
});

it.runIf(!canvasAvailable)("canvas indisponible : tests de rendu ignorés", (ctx) => ctx.skip(SKIP_REASON));
