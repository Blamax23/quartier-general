import { drawText } from "@/engine/font";
import { rr } from "@/engine/pixel";
import { rectRecorder, type PixelRect } from "./pixelRects";

export const VIDEO_ORANGE = "#e8734a";
export const DEV_BLUE = "#4a8fe8";

/** Logo 16 × 16 : carré arrondi mi-orange (vidéo), mi-bleu (dev), « QG » en police pixel. */
function logoRects(): PixelRect[] {
  const { g, rects } = rectRecorder();
  g.fillStyle = "#2b2233";
  rr(g, 0, 0, 16, 16, 3);
  g.fillStyle = VIDEO_ORANGE;
  rr(g, 1, 1, 14, 14, 2);
  g.fillStyle = DEV_BLUE;
  rr(g, 8, 1, 7, 14, 2);
  g.fillRect(8, 1, 2, 14);
  g.fillStyle = "#fff8ea";
  g.fillRect(2, 2, 12, 1);
  drawText(g, 4, 6, "QG", "#ffffff");
  g.fillStyle = "#f2c94c";
  g.fillRect(7, 12, 2, 2);
  return rects;
}

const RECTS = logoRects();

export function QgLogo({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      role="img"
      aria-label="QG"
    >
      {RECTS.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />
      ))}
    </svg>
  );
}
