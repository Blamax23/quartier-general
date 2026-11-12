import "./setup";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TOOLS } from "@/data/tools";
import { ToolsBar } from "@/ui/ToolsBar";

describe("ToolsBar", () => {
  it("shows 43 tiles: an image for the 38 tools with a logo, initials for the 5 others", () => {
    render(<ToolsBar connected={new Set()} current={null} onOpen={() => {}} />);
    const bar = screen.getByRole("toolbar", { name: "Logiciels" });
    const tiles = within(bar).getAllByRole("button");
    expect(tiles).toHaveLength(43);
    const withImg = tiles.filter((t) => t.querySelector("img"));
    expect(withImg).toHaveLength(38);
    for (const t of withImg) {
      const tool = TOOLS.find((x) => x.id === t.dataset.tool)!;
      expect(t.querySelector("img")!.getAttribute("src")).toBe(`/logos/${tool.id}.svg`);
    }
    const initials = tiles.filter((t) => !t.querySelector("img"));
    expect(initials.map((t) => t.dataset.tool).sort()).toEqual(["adrille-rallye", "frame-io", "pennylane", "sendcloud", "testflight"]);
    expect(within(bar).getByRole("button", { name: "Frame.io" })).toHaveTextContent("FR");
    expect(bar).toHaveTextContent("43");
  });

  it("marks connected and current tiles, and opens on click", () => {
    const onOpen = vi.fn();
    render(<ToolsBar connected={new Set(["github"])} current="figma" onOpen={onOpen} />);
    expect(screen.getByRole("button", { name: "GitHub" })).toHaveClass("cx");
    expect(screen.getByRole("button", { name: "Figma" })).toHaveClass("on");
    fireEvent.click(screen.getByRole("button", { name: "Notion" }));
    expect(onOpen).toHaveBeenCalledWith("notion");
  });
});
