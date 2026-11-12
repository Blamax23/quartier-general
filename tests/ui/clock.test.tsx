import "./setup";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Clock } from "@/ui/Clock";
import { deskStates } from "./helpers";

describe("Clock", () => {
  it("always shows the rally count, zero included", () => {
    const states = deskStates();
    const { unmount } = render(<Clock agents={() => states} />);
    expect(screen.getByRole("status", { name: "Horloge" })).toHaveTextContent("29 agents · 29 au poste · 0 en rallye");
    unmount();
    for (const id of ["lucas", "tom", "enzo"]) states.find((s) => s.id === id)!.state = "away";
    render(<Clock agents={() => states} />);
    expect(screen.getByRole("status", { name: "Horloge" })).toHaveTextContent("29 agents · 26 au poste · 3 en rallye");
  });
});
