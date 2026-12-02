import "./setup";
import { StrictMode } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentId } from "@/data/agents";
import type { RealtimeClient } from "@/office/customization";
import { Office, type OfficeDeps } from "@/ui/Office";
import { MAXIME, fakeRenderer, fakeSource, fakeWorld, type FakeRenderer } from "./helpers";

vi.mock("@/app/actions", () => ({
  renameAgent: vi.fn(async () => ({ ok: true })),
  saveMyLook: vi.fn(async () => ({ ok: true })),
  setToolConnected: vi.fn(async () => ({ ok: true })),
  createMission: vi.fn(async () => ({ ok: true })),
  decideMission: vi.fn(async () => ({ ok: true })),
  retryMission: vi.fn(async () => ({ ok: true })),
  kickMissions: vi.fn(async () => ({ ok: true })),
  replyMission: vi.fn(async () => ({ ok: true })),
  cancelMission: vi.fn(async () => ({ ok: true })),
  saveProject: vi.fn(async () => ({ ok: true })),
  setProjectHidden: vi.fn(async () => ({ ok: true })),
  signOut: vi.fn(async () => undefined),
}));

type Handler = (p: { new: Record<string, unknown> }) => void;
function fakeRealtime() {
  const handlers: { table: string; cb: Handler }[] = [];
  const channel = {
    on(_t: string, f: Record<string, unknown>, cb: Handler) {
      handlers.push({ table: String(f.table), cb });
      return channel;
    },
    subscribe: vi.fn(),
  };
  const client: RealtimeClient = { channel: () => channel, removeChannel: vi.fn() };
  const emit = (table: string, row: Record<string, unknown>) => {
    for (const h of handlers) if (h.table === table) h.cb({ new: row });
  };
  return { client, emit };
}

let renderer: FakeRenderer;
let src: ReturnType<typeof fakeSource>;

function mount(extra: Partial<OfficeDeps> = {}, hit: AgentId | null = null, strict = false) {
  renderer = fakeRenderer(hit);
  src = fakeSource();
  const actions = {
    renameAgent: vi.fn(async () => ({ ok: true as const })),
    saveMyLook: vi.fn(async () => ({ ok: true as const })),
    setToolConnected: vi.fn(async () => ({ ok: true as const })),
    signOut: vi.fn(async () => undefined),
  };
  const deps: Partial<OfficeDeps> = {
    createRenderer: vi.fn(() => renderer),
    buildWorld: vi.fn(() => fakeWorld()),
    createSource: vi.fn(() => src),
    realtimeClient: () => null,
    missionsClient: () => null,
    logoImages: () => () => null,
    navigate: vi.fn(),
    actions,
    ...extra,
  };
  const office = <Office init={{ me: MAXIME, overrides: [], tools: [] }} deps={deps} />;
  const view = render(strict ? <StrictMode>{office}</StrictMode> : office);
  return { ...view, deps, actions };
}

describe("Office", () => {
  beforeEach(() => vi.clearAllMocks());

  it("creates the renderer client-side with logos and tool users, and starts the source", () => {
    const { deps } = mount();
    expect(deps.createRenderer).toHaveBeenCalledTimes(1);
    const opts = (deps.createRenderer as ReturnType<typeof vi.fn>).mock.calls[0][5];
    expect(opts.usersOf("github")).toContain("victor");
    expect(typeof opts.logoImage).toBe("function");
    expect(src.start).toHaveBeenCalled();
    expect(renderer.resize).toHaveBeenCalled();
  });

  it("TopBar: logo, title, three menus, account name and sign-out, never « Toi »", () => {
    mount();
    const nav = screen.getByRole("navigation");
    expect(within(nav).getByRole("img", { name: "QG" })).toBeInTheDocument();
    expect(within(nav).getByText("Quartier Général")).toBeInTheDocument();
    for (const m of ["Équipe", "Pôles", "Journal"]) expect(within(nav).getByRole("button", { name: new RegExp(m) })).toBeInTheDocument();
    expect(within(nav).getByText("Maxime")).toBeInTheDocument();
    expect(within(nav).getByRole("button", { name: "Se déconnecter" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Équipe/ }));
    expect(document.body.textContent).not.toMatch(/\bToi\b/i);
    fireEvent.click(screen.getByRole("button", { name: /Pôles/ }));
    expect(document.body.textContent).not.toMatch(/\bToi\b/i);
  });

  it("Équipe lists 29 agents with a status dot, by wing; a click opens the panel and selects", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: /Équipe/ }));
    const menu = screen.getByRole("menu", { name: "Équipe" });
    expect(within(menu).getByText("Vidéo · Adrien")).toBeInTheDocument();
    expect(within(menu).getByText("Dev · Maxime")).toBeInTheDocument();
    const items = within(menu).getAllByRole("menuitem");
    expect(items).toHaveLength(29);
    for (const it of items) expect(it.querySelector("i.dot")).not.toBeNull();
    fireEvent.click(within(menu).getByRole("menuitem", { name: /Victor/ }));
    const panel = screen.getByRole("complementary", { name: "Fiche agent" });
    expect(within(panel).getByRole("heading", { name: "Victor" })).toBeInTheDocument();
    expect(renderer.setSelected).toHaveBeenLastCalledWith("victor");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("Pôles shows « x/y au poste » and a click pulses the room and its sign", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: /Pôles/ }));
    const menu = screen.getByRole("menu", { name: "Pôles" });
    const terrain = within(menu).getByRole("menuitem", { name: /Vidéaste terrain/ });
    expect(terrain).toHaveTextContent("3/3 au poste");
    expect(within(menu).getByText("Espaces communs")).toBeInTheDocument();
    fireEvent.click(terrain);
    expect(renderer.pulseRoom).toHaveBeenCalledWith("terrain");
    expect(document.querySelector('.hq-sign[data-room="terrain"]')).toHaveClass("pulse");
  });

  it("Journal shows work events only", () => {
    mount();
    act(() => {
      src.emit({ at: new Date(), kind: "life", text: "Lucas prend un café" });
      src.emit({ at: new Date(), kind: "work", text: "Nina → Romain : rushes triés" });
    });
    fireEvent.click(screen.getByRole("button", { name: /Journal/ }));
    const menu = screen.getByRole("region", { name: "Journal" });
    expect(within(menu).getByText(/rushes triés/)).toBeInTheDocument();
    expect(within(menu).queryByText(/café/)).toBeNull();
    // le fil de bulles en bas à gauche montre les deux
    const feed = screen.getByRole("log");
    expect(within(feed).getByText(/prend un café/)).toBeInTheDocument();
  });

  it("a tool tile opens the popover and highlights the tool; closing clears it", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "GitHub" }));
    const pop = screen.getByRole("dialog", { name: "GitHub" });
    expect(pop).toBeInTheDocument();
    expect(renderer.setToolHighlight).toHaveBeenLastCalledWith("github");
    fireEvent.click(within(pop).getByRole("button", { name: "Fermer" }));
    expect(screen.queryByRole("dialog", { name: "GitHub" })).toBeNull();
    expect(renderer.setToolHighlight).toHaveBeenLastCalledWith(null);
  });

  it("canvas click on an agent opens the panel; empty click closes it; hover sets the hover", () => {
    mount({}, "lucas");
    const canvas = document.querySelector("canvas")!;
    fireEvent.mouseMove(canvas, { clientX: 10, clientY: 10 });
    expect(renderer.setHover).toHaveBeenLastCalledWith("lucas");
    fireEvent.click(canvas, { clientX: 10, clientY: 10 });
    expect(screen.getByRole("complementary", { name: "Fiche agent" })).toBeInTheDocument();
    expect(renderer.setSelected).toHaveBeenLastCalledWith("lucas");
    renderer.hitTest.mockReturnValue(null);
    fireEvent.click(canvas, { clientX: 500, clientY: 500 });
    expect(screen.queryByRole("complementary", { name: "Fiche agent" })).toBeNull();
    expect(renderer.setSelected).toHaveBeenLastCalledWith(null);
  });

  it("dims the sign above a hovered or selected agent so its name tag shows", () => {
    mount({}, "lucas");
    const canvas = document.querySelector("canvas")!;
    const terrain = () => document.querySelector('.hq-sign[data-room="terrain"]')!;
    expect(terrain()).not.toHaveClass("dim");
    fireEvent.mouseMove(canvas, { clientX: 10, clientY: 10 });
    expect(terrain()).toHaveClass("dim");
    fireEvent.mouseLeave(canvas);
    expect(terrain()).not.toHaveClass("dim");
    fireEvent.click(canvas, { clientX: 10, clientY: 10 });
    expect(terrain()).toHaveClass("dim");
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(terrain()).not.toHaveClass("dim");
  });

  it("loads the logos once even when StrictMode remounts the engine", () => {
    const logoImages = vi.fn(() => () => null);
    const { deps } = mount({ logoImages }, null, true);
    expect(deps.createRenderer).toHaveBeenCalledTimes(2);
    expect(logoImages).toHaveBeenCalledTimes(1);
  });

  it("leaves no pending timer after unmount (popover placement included)", () => {
    vi.useFakeTimers();
    try {
      const { unmount } = mount();
      fireEvent.click(screen.getByRole("button", { name: "GitHub" }));
      fireEvent.click(screen.getByRole("button", { name: "Figma" }));
      unmount();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("ambiance buttons call setMode", () => {
    mount();
    const modes: [string, string][] = [["Matin", "matin"], ["Journée", "jour"], ["Soir", "soir"], ["Nuit", "nuit"], ["Auto (heure réelle)", "auto"]];
    for (const [label, mode] of modes) {
      fireEvent.click(screen.getByRole("button", { name: label }));
      expect(renderer.setMode).toHaveBeenLastCalledWith(mode);
    }
    expect(screen.getByRole("button", { name: "Auto (heure réelle)" })).toHaveAttribute("aria-pressed", "true");
  });

  it("fullscreen targets the office container and resizes to the window", () => {
    const { container } = mount();
    const wrap = container.querySelector(".qg-office") as HTMLElement;
    const request = vi.fn(async () => undefined);
    wrap.requestFullscreen = request;
    fireEvent.click(screen.getByRole("button", { name: /Plein écran/ }));
    expect(request).toHaveBeenCalled();
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => wrap });
    act(() => {
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    expect(renderer.resize).toHaveBeenLastCalledWith(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => null });
    act(() => {
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    expect(container.querySelector(".qg-office")).not.toHaveClass("is-fs");
  });

  it("outside fullscreen the office fits the visible window (width of its container, height below its top)", () => {
    const saved = { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio, y: window.scrollY };
    const set = (k: string, v: number) => Object.defineProperty(window, k, { configurable: true, writable: true, value: v });
    try {
      const { container } = mount();
      const wrap = container.querySelector(".qg-office") as HTMLElement;
      Object.defineProperty(wrap, "clientWidth", { configurable: true, get: () => 1900 });
      // 70 px au-dessus du bureau dans le document, page défilée de 30 px : top client = 40
      wrap.getBoundingClientRect = () => ({ top: 40, left: 0, width: 1900, height: 0, right: 1900, bottom: 40, x: 0, y: 40, toJSON: () => ({}) });
      set("innerWidth", 1920);
      set("innerHeight", 970);
      set("devicePixelRatio", 2);
      set("scrollY", 30);
      act(() => {
        window.dispatchEvent(new Event("resize"));
      });
      expect(renderer.resize).toHaveBeenLastCalledWith(1900, 900, 2);
      // fenêtre minuscule : hauteur minimale
      set("innerHeight", 300);
      act(() => {
        window.dispatchEvent(new Event("resize"));
      });
      expect(renderer.resize).toHaveBeenLastCalledWith(1900, 480, 2);
    } finally {
      set("innerWidth", saved.w);
      set("innerHeight", saved.h);
      set("devicePixelRatio", saved.dpr);
      set("scrollY", saved.y);
    }
  });

  it("a tab coming back to the foreground re-reads both tables and catches up", async () => {
    const rt = fakeRealtime();
    const from = vi.fn((t: string) => ({
      select: async () => ({
        data: t === "agent_overrides" ? [{ agent_id: "lucas", wing: "video", name: "Lucien", look: null }] : [{ tool_id: "github", connected: true }],
        error: null,
      }),
    }));
    mount({ realtimeClient: () => ({ ...rt.client, from }) });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(from).toHaveBeenCalledWith("agent_overrides");
    expect(from).toHaveBeenCalledWith("tool_connections");
    fireEvent.click(screen.getByRole("button", { name: /Équipe/ }));
    expect(within(screen.getByRole("menu", { name: "Équipe" })).getByRole("menuitem", { name: /Lucien/ })).toBeInTheDocument();
  });

  it("a realtime rename from the other account shows everywhere without reload", () => {
    const rt = fakeRealtime();
    mount({ realtimeClient: () => rt.client });
    fireEvent.click(screen.getByRole("button", { name: /Équipe/ }));
    act(() => rt.emit("agent_overrides", { agent_id: "lucas", wing: "video", name: "Lucien", look: null }));
    const menu = screen.getByRole("menu", { name: "Équipe" });
    expect(within(menu).getByRole("menuitem", { name: /Lucien/ })).toBeInTheDocument();
    fireEvent.click(within(menu).getByRole("menuitem", { name: /Lucien/ }));
    expect(screen.getByRole("heading", { name: "Lucien" })).toBeInTheDocument();
  });

  it("a realtime tool connection marks the tile and enters the journal", () => {
    const rt = fakeRealtime();
    mount({ realtimeClient: () => rt.client });
    act(() => rt.emit("tool_connections", { tool_id: "figma", connected: true }));
    expect(screen.getByRole("button", { name: "Figma" })).toHaveClass("cx");
    fireEvent.click(screen.getByRole("button", { name: /Journal/ }));
    expect(within(screen.getByRole("region", { name: "Journal" })).getByText(/Figma est connecté/)).toBeInTheDocument();
  });

  it("own agent panel opens the avatar editor", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: /Équipe/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Maxime/ }));
    fireEvent.click(screen.getByRole("button", { name: "Modifier mon avatar" }));
    expect(screen.getByRole("dialog", { name: "Mon avatar" })).toBeInTheDocument();
  });

  it("unmount destroys the renderer", () => {
    const { unmount } = mount();
    unmount();
    expect(renderer.destroy).toHaveBeenCalled();
  });
});
