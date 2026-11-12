export type Call = [string, ...unknown[]];

/** Faux contexte 2D qui enregistre les appels de dessin. */
export function fakeCtx() {
  const calls: Call[] = [];
  const g = {
    fillStyle: "" as string | CanvasGradient | CanvasPattern,
    strokeStyle: "" as string | CanvasGradient | CanvasPattern,
    lineWidth: 1,
    fillRect: (...a: number[]) => void calls.push(["fillRect", ...a]),
    beginPath: () => void calls.push(["beginPath"]),
    moveTo: (...a: number[]) => void calls.push(["moveTo", ...a]),
    lineTo: (...a: number[]) => void calls.push(["lineTo", ...a]),
    closePath: () => void calls.push(["closePath"]),
    fill: () => void calls.push(["fill", g.fillStyle]),
    stroke: () => void calls.push(["stroke", g.strokeStyle]),
  };
  return { g, calls, rects: () => calls.filter((c) => c[0] === "fillRect") };
}
