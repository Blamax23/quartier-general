import "./setup";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { AgentId } from "@/data/agents";
import { PROFILES } from "@/data/profiles";
import type { OfficeStore } from "@/office/store";
import { AgentPanel } from "@/ui/AgentPanel";
import { createCommands, type OfficeActions } from "@/ui/commands";
import { ADRIEN, MAXIME, deskStates, mkStore } from "./helpers";

function setup(id: AgentId, store: OfficeStore = mkStore(), actions: Partial<OfficeActions> = {}) {
  const acts: OfficeActions = {
    renameAgent: vi.fn(async () => ({ ok: true as const })),
    saveMyLook: vi.fn(async () => ({ ok: true as const })),
    setToolConnected: vi.fn(async () => ({ ok: true as const })),
    ...actions,
  };
  const cmds = createCommands(store, acts, vi.fn());
  const states = deskStates();
  const props = {
    store, agents: () => states, onClose: vi.fn(), onOpenAgent: vi.fn(), onOpenTool: vi.fn(),
    onRename: cmds.rename, onEditLook: vi.fn(),
  };
  const view = render(<AgentPanel id={id} {...props} />);
  return { ...view, props, acts, store };
}

const panel = () => screen.getByRole("complementary", { name: "Fiche agent" });

describe("AgentPanel", () => {
  it("shows title, job, skills, tools with state, boss and team counts", () => {
    const store = mkStore(MAXIME, [{ tool_id: "github", connected: true }]);
    const { props } = setup("victor", store);
    const p = panel();
    expect(within(p).getByRole("heading", { name: "Victor" })).toBeInTheDocument();
    expect(within(p).getByText("CTO", { selector: ".tt" })).toBeInTheDocument();
    expect(within(p).getByText(PROFILES.victor.job)).toBeInTheDocument();
    for (const s of PROFILES.victor.skills) expect(within(p).getByText(s)).toBeInTheDocument();
    const tools = within(p).getByRole("list", { name: "Outils utilisés" });
    expect(within(tools).getAllByRole("button")).toHaveLength(PROFILES.victor.tools.length);
    expect(within(tools).getByRole("button", { name: /GitHub/ })).toHaveTextContent("Connecté");
    expect(within(tools).getByRole("button", { name: /Linear/ })).toHaveTextContent("À connecter");
    fireEvent.click(within(tools).getByRole("button", { name: /Linear/ }));
    expect(props.onOpenTool).toHaveBeenCalledWith("linear");
    expect(within(p).getByText("Au poste")).toBeInTheDocument();
    // responsable, cliquable
    fireEvent.click(within(p).getByRole("button", { name: /Maxime/ }));
    expect(props.onOpenAgent).toHaveBeenCalledWith("maxime");
    expect(within(p).getByText("À SA CHARGE · 4 DIRECTS · 9 AU TOTAL")).toBeInTheDocument();
    expect(within(p).getByRole("button", { name: /Léa/ })).toBeInTheDocument();
  });

  it("CEO panels say who leads, never « Toi »", () => {
    setup("maxime");
    expect(panel()).toHaveTextContent("Personne : il dirige l’aile dev.");
    expect(panel()).toHaveTextContent("À SA CHARGE · 3 DIRECTS · 17 AU TOTAL");
    expect(document.body.textContent).not.toMatch(/\bToi\b/i);
  });

  it("an agent without a team says so", () => {
    setup("tom");
    expect(panel()).toHaveTextContent("À SA CHARGE");
    expect(panel()).toHaveTextContent("Aucun agent sous sa responsabilité.");
  });

  it("shows the rename pencil only for agents of the account's wing", () => {
    const { unmount } = setup("victor", mkStore(MAXIME));
    expect(screen.getByRole("button", { name: "Renommer" })).toBeInTheDocument();
    unmount();
    setup("lucas", mkStore(MAXIME));
    expect(screen.queryByRole("button", { name: "Renommer" })).toBeNull();
  });

  it("the avatar button is only on the account's own agent", () => {
    const a = setup("maxime", mkStore(MAXIME));
    fireEvent.click(screen.getByRole("button", { name: "Modifier mon avatar" }));
    expect(a.props.onEditLook).toHaveBeenCalled();
    a.unmount();
    const b = setup("victor", mkStore(MAXIME));
    expect(screen.queryByRole("button", { name: "Modifier mon avatar" })).toBeNull();
    b.unmount();
    setup("maxime", mkStore(ADRIEN));
    expect(screen.queryByRole("button", { name: "Modifier mon avatar" })).toBeNull();
  });

  it("renames optimistically and keeps the new name on success", async () => {
    const { acts, store } = setup("victor");
    fireEvent.click(screen.getByRole("button", { name: "Renommer" }));
    const input = screen.getByRole("textbox", { name: "Nouveau prénom" });
    expect(input).toHaveAttribute("maxLength", "16");
    fireEvent.change(input, { target: { value: "Vic" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    });
    expect(acts.renameAgent).toHaveBeenCalledWith("victor", "Vic");
    expect(store.getName("victor")).toBe("Vic");
    expect(screen.getByRole("heading", { name: "Vic" })).toBeInTheDocument();
  });

  it("validates the name before calling the action", async () => {
    const { acts } = setup("victor");
    fireEvent.click(screen.getByRole("button", { name: "Renommer" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Nouveau prénom" }), { target: { value: "Léa" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Ce prénom est déjà pris.");
    expect(acts.renameAgent).not.toHaveBeenCalled();
  });

  it("shows error and keeps old name when save is refused", async () => {
    const { store } = setup("victor", mkStore(), {
      renameAgent: vi.fn(async () => ({ ok: false as const, status: 403 as const, error: "Tu ne peux renommer que les agents de ton aile." })),
    });
    fireEvent.click(screen.getByRole("button", { name: "Renommer" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Nouveau prénom" }), { target: { value: "Vic" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Tu ne peux renommer que les agents de ton aile.");
    expect(screen.getByRole("heading", { name: "Victor" })).toBeInTheDocument();
    expect(store.getName("victor")).toBe("Victor");
  });
});
