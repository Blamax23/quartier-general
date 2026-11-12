import "./setup";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ROOMS } from "@/data/rooms";
import { P } from "@/engine/iso";
import { Signs, signAnchor } from "@/ui/Signs";

const layout = { scale: 1.5, offX: 32, offY: 54 };

describe("Signs", () => {
  it("renders one sign per room (24)", () => {
    const { container } = render(<Signs layout={layout} pulse={null} />);
    expect(container.querySelectorAll(".hq-sign")).toHaveLength(24);
    expect(ROOMS).toHaveLength(24);
  });

  it("applies the border patterns and the neon glow", () => {
    const { container } = render(<Signs layout={layout} pulse={null} />);
    const sign = (id: string) => container.querySelector(`.hq-sign[data-room="${id}"]`)!;
    expect(sign("terrain")).toHaveClass("b-check");
    expect(sign("design")).toHaveClass("b-rainbow");
    expect(sign("tests")).toHaveClass("b-stripes");
    for (const id of ["reseaux", "ia", "ceo", "veille"]) expect(sign(id)).toHaveClass("glow");
    expect(container.querySelectorAll(".hq-sign.glow")).toHaveLength(4);
    expect(sign("web")).toHaveTextContent("STUDIO WEB");
    expect(sign("print").querySelector("svg")).not.toBeNull();
    expect(sign("wc").querySelector("svg")).toBeNull();
  });

  it("anchors above the room centre and places at (scene + off) × scale", () => {
    const web = ROOMS.find((r) => r.id === "web")!;
    const [x, y, w, h] = web.rect;
    const c = P(x + w / 2, y + h / 2);
    expect(signAnchor(web)).toEqual([c[0], c[1] - (h * 6 + 18)]);
    const veille = ROOMS.find((r) => r.id === "veille")!;
    const v = P(veille.rect[0] + veille.rect[2] / 2, veille.rect[1] + veille.rect[3] / 2);
    expect(signAnchor(veille)).toEqual([v[0], v[1] - 20]);

    const { container } = render(<Signs layout={layout} pulse={null} />);
    const el = container.querySelector('.hq-sign[data-room="web"]') as HTMLElement;
    const [ax, ay] = signAnchor(web);
    expect(parseFloat(el.style.left)).toBeCloseTo((ax + 32) * 1.5, 1);
    expect(parseFloat(el.style.top)).toBeCloseTo((ay + 54) * 1.5, 1);
    expect((container.firstChild as HTMLElement).style.getPropertyValue("--s")).toBe("1.500");
  });

  it("pulses the requested room's sign", () => {
    const { container } = render(<Signs layout={layout} pulse={{ room: "ia", n: 1 }} />);
    expect(container.querySelector('.hq-sign[data-room="ia"]')).toHaveClass("pulse");
    expect(container.querySelectorAll(".hq-sign.pulse")).toHaveLength(1);
  });
});
