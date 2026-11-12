import "./setup";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ActionResult } from "@/app/actionResult";
import type { ToolRow } from "@/office/customization";
import { createCommands } from "@/ui/commands";
import { ToolPopover } from "@/ui/ToolPopover";
import { mkStore } from "./helpers";

function deferred() {
  let resolve!: (r: ActionResult) => void;
  const promise = new Promise<ActionResult>((r) => (resolve = r));
  return { promise, resolve };
}

function setup(toolId: "github" | "whatsapp" | "godot" = "github", tools: ToolRow[] = []) {
  const store = mkStore(undefined, tools);
  const d = deferred();
  const actions = {
    renameAgent: vi.fn(),
    saveMyLook: vi.fn(),
    setToolConnected: vi.fn(() => d.promise),
  };
  const cmds = createCommands(store, actions, vi.fn());
  const highlight = vi.fn();
  const onClose = vi.fn();
  const onOpenAgent = vi.fn();
  const view = render(
    <ToolPopover toolId={toolId} store={store} onToggle={cmds.setTool} onClose={onClose}
      onOpenAgent={onOpenAgent} setToolHighlight={highlight} connectDelay={0} />,
  );
  return { ...view, store, d, actions, highlight, onClose, onOpenAgent };
}

describe("ToolPopover", () => {
  it("shows name, category, connector badge and the demo note", () => {
    setup();
    const pop = screen.getByRole("dialog", { name: "GitHub" });
    expect(within(pop).getByText("Code")).toBeInTheDocument();
    expect(within(pop).getByText("Officiel")).toBeInTheDocument();
    expect(within(pop).getByText(/Démo/)).toBeInTheDocument();
    expect(within(pop).getByText("Non connecté")).toBeInTheDocument();
  });

  it("badges API and community connectors", () => {
    setup("whatsapp");
    expect(screen.getByText("API à brancher")).toBeInTheDocument();
  });

  it("community badge", () => {
    setup("godot");
    expect(screen.getByText("Communautaire")).toBeInTheDocument();
  });

  it("Connecter → Connexion… → ✓ Connecté · Déconnecter when the action succeeds", async () => {
    const { d, actions, store } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Connecter GitHub" }));
    expect(screen.getByRole("button", { name: "Connexion…" })).toBeDisabled();
    expect(actions.setToolConnected).toHaveBeenCalledWith("github", true);
    await act(async () => d.resolve({ ok: true }));
    expect(screen.getByRole("button", { name: "✓ Connecté · Déconnecter" })).toBeInTheDocument();
    expect(store.connected.has("github")).toBe(true);
  });

  it("✓ Connecté · Déconnecter → Déconnexion… → Connecter X when the disconnect succeeds", async () => {
    const { d, actions, store } = setup("github", [{ tool_id: "github", connected: true }]);
    fireEvent.click(screen.getByRole("button", { name: "✓ Connecté · Déconnecter" }));
    expect(screen.getByRole("button", { name: "Déconnexion…" })).toBeDisabled();
    expect(screen.getByText("Connecté")).toBeInTheDocument();
    expect(actions.setToolConnected).toHaveBeenCalledWith("github", false);
    await act(async () => d.resolve({ ok: true }));
    expect(screen.getByRole("button", { name: "Connecter GitHub" })).toBeInTheDocument();
    expect(store.connected.has("github")).toBe(false);
  });

  it("reverts and shows the error when the connection is refused", async () => {
    const { d, store } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Connecter GitHub" }));
    await act(async () => d.resolve({ ok: false, error: "Enregistrement impossible, réessaie dans un instant." }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enregistrement impossible");
    expect(screen.getByRole("button", { name: "Connecter GitHub" })).toBeInTheDocument();
    expect(store.connected.has("github")).toBe(false);
  });

  it("lists the tool's users, clickable to their panel", () => {
    const { onOpenAgent } = setup();
    expect(screen.getByText("Utilisé par 8 agents")).toBeInTheDocument();
    const users = screen.getByRole("list", { name: "Agents qui l’utilisent" });
    expect(within(users).getAllByRole("button")).toHaveLength(8);
    fireEvent.click(within(users).getByRole("button", { name: "Victor" }));
    expect(onOpenAgent).toHaveBeenCalledWith("victor");
  });

  it("highlights the tool on open and clears it on close", () => {
    const { highlight, unmount, onClose } = setup();
    expect(highlight).toHaveBeenLastCalledWith("github");
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(onClose).toHaveBeenCalled();
    unmount();
    expect(highlight).toHaveBeenLastCalledWith(null);
  });
});
