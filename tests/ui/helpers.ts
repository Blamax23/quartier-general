import { vi } from "vitest";
import { AGENTS, type AgentId } from "@/data/agents";
import type { Renderer } from "@/engine/renderer";
import type { World } from "@/engine/world";
import { createOfficeStore, type OfficeMe } from "@/office/store";
import type { ToolRow, OverrideRow } from "@/office/customization";
import type { AgentState, OfficeEvent } from "@/sim/source";
import type { Simulation } from "@/sim/source";

export const MAXIME: OfficeMe = { agentId: "maxime", wing: "dev", firstName: "Maxime" };
export const ADRIEN: OfficeMe = { agentId: "adrien", wing: "video", firstName: "Adrien" };

export function mkStore(me: OfficeMe = MAXIME, tools: ToolRow[] = [], overrides: OverrideRow[] = []) {
  return createOfficeStore({ me, overrides, tools });
}

/** Tous les agents assis à leur poste. */
export function deskStates(): AgentState[] {
  return AGENTS.map((a) => ({
    id: a.id, x: a.seat.x, y: a.seat.y, dir: a.seat.facing, pose: "sit", state: "desk", hidden: false,
    hold: null, bubble: "", activity: "Au poste", flashColor: null, flashUntil: 0,
  }));
}

export function fakeSource(states: AgentState[] = deskStates()) {
  const listeners = new Set<(e: OfficeEvent) => void>();
  const src: Simulation & { emit(e: OfficeEvent): void } = {
    start: vi.fn(),
    stop: vi.fn(),
    step: vi.fn(),
    playChain: vi.fn(),
    time: () => 0,
    agents: () => states,
    world: () => ({ cafe: false, micro: false, print: false, frigo: false, wc: false, away: false, car: { dx: 0, state: "parked" } }),
    onEvent(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    emit(e) {
      for (const cb of listeners) cb(e);
    },
  };
  return src;
}

export type FakeRenderer = { [K in keyof Renderer]: ReturnType<typeof vi.fn> } & Renderer;

export function fakeRenderer(hit: AgentId | null = null): FakeRenderer {
  return {
    setMode: vi.fn(),
    setSelected: vi.fn(),
    setHover: vi.fn(),
    setToolHighlight: vi.fn(),
    pulseRoom: vi.fn(),
    hitTest: vi.fn(() => hit),
    resize: vi.fn(),
    layout: vi.fn(() => ({ scale: 1, offX: 32, offY: 54, cw: 1024, ch: 620 })),
    destroy: vi.fn(),
  } as unknown as FakeRenderer;
}

export function fakeWorld(): World {
  return { sprites: [], lights: [], glowPoints: new Map(), deskOf: () => [0, 0, 1, 1], staticLayer: () => document.createElement("canvas") };
}
