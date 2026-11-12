import "./setup";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AGENTS, type Look } from "@/data/agents";
import { lookSchema } from "@/data/lookSchema";
import { AvatarEditor } from "@/ui/AvatarEditor";
import { createCommands } from "@/ui/commands";
import { mkStore } from "./helpers";
import { canvasAvailable, SKIP_REASON } from "../engine/nodeCanvas";

const base = AGENTS.find((a) => a.id === "maxime")!.look;

function setup(onSave = vi.fn<(l: Look) => Promise<string | null>>(async () => null)) {
  const onClose = vi.fn();
  const view = render(<AvatarEditor look={base} onSave={onSave} onClose={onClose} />);
  const dialog = screen.getByRole("dialog", { name: "Mon avatar" });
  const preview = () => (dialog.querySelector("canvas.preview") as HTMLCanvasElement).toDataURL();
  return { ...view, dialog, onSave, onClose, preview };
}

describe("AvatarEditor", () => {
  it("offers 9 hairstyles, hair/skin/top/bottom colours and accessories", () => {
    const { dialog } = setup();
    const hair = within(dialog).getByRole("group", { name: "Coiffure" });
    expect(within(hair).getAllByRole("button")).toHaveLength(9);
    for (const label of ["Courte", "Longue", "Chignon", "Queue-de-cheval", "Bouclée", "Carré", "Chauve", "Casquette", "Bonnet"])
      expect(within(hair).getByRole("button", { name: label })).toBeInTheDocument();
    for (const g of ["Cheveux", "Peau", "Haut", "Bas"])
      expect(within(within(dialog).getByRole("group", { name: g })).getAllByRole("button").length).toBeGreaterThanOrEqual(4);
    const acc = within(dialog).getByRole("group", { name: "Accessoires" });
    for (const label of ["Lunettes", "Barbe", "Casque audio", "Cravate", "Veste de rallye", "Sweat"])
      expect(within(acc).getByRole("button", { name: label })).toBeInTheDocument();
  });

  it.skipIf(!canvasAvailable)("redraws the preview on every change", () => {
    const { dialog, preview } = setup();
    const canvas = dialog.querySelector("canvas.preview") as HTMLCanvasElement;
    expect(canvas.style.width).toBe("72px"); // 24 px × 3
    expect(canvas.style.height).toBe("120px");
    const p0 = preview();
    fireEvent.click(within(within(dialog).getByRole("group", { name: "Coiffure" })).getByRole("button", { name: "Bouclée" }));
    const p1 = preview();
    expect(p1).not.toBe(p0);
    const tops = within(within(dialog).getByRole("group", { name: "Haut" })).getAllByRole("button");
    fireEvent.click(tops.find((b) => b.getAttribute("aria-pressed") === "false")!);
    const p2 = preview();
    expect(p2).not.toBe(p1);
    fireEvent.click(within(within(dialog).getByRole("group", { name: "Accessoires" })).getByRole("button", { name: "Lunettes" }));
    expect(preview()).not.toBe(p2);
  });

  it("« Enregistrer » sends a valid look", async () => {
    const { dialog, onSave, onClose } = setup();
    fireEvent.click(within(within(dialog).getByRole("group", { name: "Coiffure" })).getByRole("button", { name: "Bonnet" }));
    fireEvent.click(within(within(dialog).getByRole("group", { name: "Accessoires" })).getByRole("button", { name: "Sweat" }));
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    });
    expect(onSave).toHaveBeenCalledTimes(1);
    const look = onSave.mock.calls[0][0];
    expect(lookSchema.safeParse(look).success).toBe(true);
    expect(look.hair).toBe("beanie");
    expect(look.extras.hoodie).toBeUndefined();
    expect(onClose).toHaveBeenCalled();
  });

  it("calls saveMyLook through the commands and reverts on failure", async () => {
    const store = mkStore();
    const saveMyLook = vi.fn(async () => ({ ok: false as const, status: 403 as const, error: "Tu ne peux modifier que ton propre avatar." }));
    const cmds = createCommands(store, { renameAgent: vi.fn(), saveMyLook, setToolConnected: vi.fn() }, vi.fn());
    const onClose = vi.fn();
    render(<AvatarEditor look={store.getLook("maxime")} onSave={cmds.saveLook} onClose={onClose} />);
    const dialog = screen.getByRole("dialog", { name: "Mon avatar" });
    fireEvent.click(within(within(dialog).getByRole("group", { name: "Coiffure" })).getByRole("button", { name: "Chauve" }));
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    });
    expect(saveMyLook).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert")).toHaveTextContent("Tu ne peux modifier que ton propre avatar.");
    expect(store.getLook("maxime").hair).toBe(base.hair);
    expect(onClose).not.toHaveBeenCalled();
  });
});

it.runIf(!canvasAvailable)("canvas indisponible : tests de rendu ignorés", (ctx) => ctx.skip(SKIP_REASON));
