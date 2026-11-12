"use client";

import { useEffect, useRef } from "react";
import type { Look } from "@/data/agents";
import { avatarParts, drawAvatar } from "@/engine/avatar";

const W = 24;
const H = 40;

/** Avatar debout, de trois quarts, dessiné par le moteur et agrandi sans lissage. */
export function AvatarCanvas({ look, scale = 3, className = "" }: { look: Look; scale?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext("2d");
    if (!g) return;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, W, H);
    drawAvatar(g, avatarParts(look, "E", "stand", null), 12, 38);
  }, [look]);
  return (
    <canvas
      ref={ref}
      className={`av ${className}`}
      width={W}
      height={H}
      style={{ width: W * scale, height: H * scale }}
      aria-hidden="true"
    />
  );
}
