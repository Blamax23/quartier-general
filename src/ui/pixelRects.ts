import type { Ctx } from "@/engine/pixel";

export interface PixelRect {
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
}

/**
 * Faux contexte 2D qui note les rectangles pleins : les primitives pixel du moteur
 * (rr, drawText…) produisent alors un SVG net à toutes les tailles, sans canvas.
 */
export function rectRecorder(): { g: Ctx; rects: PixelRect[] } {
  const rects: PixelRect[] = [];
  const g = {
    fillStyle: "#000000" as Ctx["fillStyle"],
    strokeStyle: "#000000" as Ctx["strokeStyle"],
    lineWidth: 1,
    fillRect(x: number, y: number, w: number, h: number) {
      if (w > 0 && h > 0) rects.push({ x, y, w, h, fill: String(g.fillStyle) });
    },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    fill() {},
    stroke() {},
  } as Ctx;
  return { g, rects };
}
