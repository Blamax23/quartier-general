import "../ui/setup";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { readOffice } from "@/app/officeInit";
import { AccountMissing, ReadError } from "@/app/OfficeScreens";

vi.mock("@/app/actions", () => ({ signOut: vi.fn() }));

const account = { first_name: "Maxime", wing: "dev", agent_id: "maxime" };
const ok = <T,>(data: T) => ({ data, error: null });
const fail = { data: null, error: { message: "boom", code: "08006" } };

describe("readOffice", () => {
  it("builds the office init from the three reads", () => {
    const r = readOffice(ok(account), ok([{ agent_id: "lucas", wing: "video" as const, name: "Luc", look: null }]), ok([{ tool_id: "github", connected: true }]));
    expect(r).toEqual({
      kind: "ok",
      init: {
        me: { agentId: "maxime", wing: "dev", firstName: "Maxime" },
        overrides: [{ agent_id: "lucas", wing: "video", name: "Luc", look: null }],
        tools: [{ tool_id: "github", connected: true }],
      },
    });
  });

  it("reports a read error instead of a missing account or defaults", () => {
    expect(readOffice(fail, ok([]), ok([])).kind).toBe("error");
    expect(readOffice(ok(account), fail, ok([])).kind).toBe("error");
    expect(readOffice(ok(account), ok([]), fail).kind).toBe("error");
  });

  it("is « missing » only for a genuinely absent or invalid account row", () => {
    expect(readOffice(ok(null), ok([]), ok([])).kind).toBe("missing");
    expect(readOffice(ok({ ...account, agent_id: "zzz" }), ok([]), ok([])).kind).toBe("missing");
    expect(readOffice(ok({ ...account, wing: "autre" }), ok([]), ok([])).kind).toBe("missing");
  });
});

describe("office screens", () => {
  it("read error: distinct message, reload and sign-out", () => {
    render(<ReadError />);
    expect(screen.getByRole("alert")).toHaveTextContent("Lecture impossible, réessaie dans un instant.");
    expect(screen.getByRole("link", { name: "Recharger" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("button", { name: "Se déconnecter" })).toBeInTheDocument();
  });
  it("missing account keeps its own message, without reload", () => {
    render(<AccountMissing />);
    expect(screen.getByRole("alert")).toHaveTextContent("aucun agent");
    expect(screen.queryByRole("link", { name: "Recharger" })).toBeNull();
  });
});
