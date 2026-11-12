import "./setup";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Feed } from "@/ui/Feed";
import { JournalMenu, PolesMenu, TeamMenu } from "@/ui/Menus";
import { QgLogo } from "@/ui/QgLogo";
import { deskStates, mkStore } from "./helpers";

describe("JournalMenu", () => {
  it("never shows life events and keeps the work ones, newest first", () => {
    const store = mkStore();
    store.pushEvent({ at: new Date(2026, 10, 12, 9, 5), kind: "work", text: "Léa → Ana : à tester" });
    store.pushEvent({ at: new Date(2026, 10, 12, 9, 6), kind: "life", text: "Hugo prend un café" });
    store.pushEvent({ at: new Date(2026, 10, 12, 9, 7), kind: "work", text: "Ana → Hugo : bug trouvé au paiement" });
    render(<JournalMenu events={store.journal()} />);
    const menu = screen.getByRole("region", { name: "Journal" });
    const rows = within(menu).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("09:07");
    expect(rows[0]).toHaveTextContent("bug trouvé");
    expect(menu).not.toHaveTextContent("café");
  });

  it("says when nothing happened yet", () => {
    render(<JournalMenu events={[]} />);
    expect(screen.getByText("Aucune activité de travail pour l’instant.")).toBeInTheDocument();
  });
});

describe("Feed", () => {
  it("renders identical events of the same millisecond without duplicate React keys", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const store = mkStore();
      const at = new Date(2026, 10, 12, 9, 5);
      for (let i = 0; i < 3; i++) store.pushEvent({ at, kind: "work", text: "Même message" });
      render(<Feed events={store.feed()} />);
      expect(within(screen.getByRole("log")).getAllByText("Même message")).toHaveLength(3);
      render(<JournalMenu events={store.journal()} />);
      const keyWarnings = err.mock.calls.filter((c) => String(c[0]).includes("same key"));
      expect(keyWarnings).toEqual([]);
    } finally {
      err.mockRestore();
    }
  });
});

describe("TeamMenu", () => {
  it("colours the dot by state and offers renaming for the account's wing only", () => {
    const states = deskStates();
    states.find((s) => s.id === "lucas")!.state = "away";
    states.find((s) => s.id === "tom")!.state = "walk";
    const onOpen = vi.fn();
    render(<TeamMenu store={mkStore()} agents={() => states} onOpenAgent={onOpen} />);
    const dot = (name: RegExp) => screen.getByRole("menuitem", { name }).querySelector("i.dot")!;
    expect(dot(/Lucas/)).toHaveAttribute("data-state", "away");
    expect(dot(/Tom/)).toHaveAttribute("data-state", "walk");
    expect(dot(/Nina/)).toHaveAttribute("data-state", "desk");
    expect(screen.queryByRole("button", { name: "Renommer Lucas" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Renommer Victor" }));
    expect(onOpen).toHaveBeenCalledWith("victor", { rename: true });
  });
});

describe("PolesMenu", () => {
  it("counts agents at their desk per pole and lists the common spaces", () => {
    const states = deskStates();
    states.find((s) => s.id === "lea")!.state = "walk";
    const onPulse = vi.fn();
    render(<PolesMenu agents={() => states} onPulseRoom={onPulse} />);
    expect(screen.getByRole("menuitem", { name: /Studio Web/ })).toHaveTextContent("2/3 au poste");
    fireEvent.click(screen.getByRole("menuitem", { name: /Imprimante/ }));
    expect(onPulse).toHaveBeenCalledWith("print");
    expect(screen.getAllByRole("menuitem")).toHaveLength(24);
  });
});

describe("QgLogo", () => {
  it("is a rounded square half orange (vidéo), half blue (dev) with « QG »", () => {
    const { container } = render(<QgLogo size={32} />);
    const svg = screen.getByRole("img", { name: "QG" });
    expect(svg).toHaveAttribute("width", "32");
    const fills = [...container.querySelectorAll("rect")].map((r) => r.getAttribute("fill"));
    expect(fills).toContain("#e8734a");
    expect(fills).toContain("#4a8fe8");
    expect(fills).toContain("#ffffff");
  });
});
