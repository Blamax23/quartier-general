import "./setup";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ConnectorInfo } from "@/data/connectors";
import type { ToolId } from "@/data/tools";
import type { ToolRow } from "@/office/customization";
import { ToolPopover } from "@/ui/ToolPopover";
import { mkStore } from "./helpers";

const VERCEL: ConnectorInfo = { tool: "vercel", secret: "QG_TOOL_VERCEL", access: "lecture", agents: ["lea", "maxime"] };

function setup(
  toolId: ToolId = "github",
  tools: ToolRow[] = [],
  connectors: ReadonlyMap<ToolId, ConnectorInfo> = new Map(),
) {
  const store = mkStore(undefined, tools);
  const highlight = vi.fn();
  const onClose = vi.fn();
  const onOpenAgent = vi.fn();
  const view = render(
    <ToolPopover toolId={toolId} store={store} onClose={onClose} onOpenAgent={onOpenAgent}
      setToolHighlight={highlight} connectors={connectors} />,
  );
  return { ...view, store, highlight, onClose, onOpenAgent };
}

describe("ToolPopover", () => {
  it("shows name, category, connector badge; no connector yet → no button, a note", () => {
    setup();
    const pop = screen.getByRole("dialog", { name: "GitHub" });
    expect(within(pop).getByText("Code")).toBeInTheDocument();
    expect(within(pop).getByText("Officiel")).toBeInTheDocument();
    expect(within(pop).getByText("Pas branché")).toBeInTheDocument();
    expect(within(pop).getByText(/Pas encore de connecteur pour les agents/)).toBeInTheDocument();
    expect(within(pop).queryByRole("button", { name: /Connecter/ })).toBeNull();
    expect(within(pop).queryByText(/Démo/)).toBeNull();
  });

  it("badges API and community connectors", () => {
    setup("whatsapp");
    expect(screen.getByText("API à brancher")).toBeInTheDocument();
  });

  it("community badge", () => {
    setup("godot");
    expect(screen.getByText("Communautaire")).toBeInTheDocument();
  });

  it("a catalogued connector without its secret explains which secret to create", () => {
    setup("vercel", [], new Map([["vercel", VERCEL]]));
    const pop = screen.getByRole("dialog", { name: "Vercel" });
    expect(within(pop).getByText("Pas branché")).toBeInTheDocument();
    expect(within(pop).getByText(/Connecteur en lecture seule, pour Léa, Maxime\./)).toBeInTheDocument();
    expect(within(pop).getByText("QG_TOOL_VERCEL")).toBeInTheDocument();
  });

  it("a connector reported by the runner is « Branché »", () => {
    setup("vercel", [{ tool_id: "vercel", connected: true }], new Map([["vercel", VERCEL]]));
    const pop = screen.getByRole("dialog", { name: "Vercel" });
    expect(within(pop).getByText("Branché")).toBeInTheDocument();
    expect(within(pop).getByText(/Vérifié par le runner/)).toBeInTheDocument();
    expect(within(pop).queryByText("QG_TOOL_VERCEL")).toBeNull();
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
