"use client";

import { useEffect, useRef } from "react";
import { TOOLS, type Tool, type ToolId } from "@/data/tools";

/** Contenu d'une tuile : le logo embarqué sur son fond, ou le monogramme. */
function TileFace({ tool }: { tool: Tool }) {
  // logos SVG locaux et minuscules : <img> simple (le nom est porté par la tuile)
  // eslint-disable-next-line @next/next/no-img-element
  return tool.logo ? <img src={tool.logo} alt="" draggable={false} /> : <span aria-hidden="true">{tool.monogram}</span>;
}

function tileStyle(tool: Tool): React.CSSProperties {
  return { background: tool.tileBg, color: tool.monoFg };
}

/** Tuile décorative (fenêtre d'outil, fiche agent). */
export function ToolTile({ tool, className = "" }: { tool: Tool; className?: string }) {
  return (
    <span className={`hq-tile ${className}`} style={tileStyle(tool)} aria-hidden="true">
      <TileFace tool={tool} />
    </span>
  );
}

export interface ToolsBarProps {
  connected: ReadonlySet<ToolId>;
  current: ToolId | null;
  onOpen(id: ToolId): void;
}

export function ToolsBar({ connected, current, onOpen }: ToolsBarProps) {
  const strip = useRef<HTMLDivElement>(null);

  // la molette verticale fait défiler la barre horizontalement
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        el.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <div className="hq-tools">
      <div className="hq-card strip" ref={strip} role="toolbar" aria-label="Logiciels">
        <div className="lbl" aria-hidden="true">
          Outils
          <br />
          {TOOLS.length}
        </div>
        {TOOLS.map((t) => (
          <button
            key={t.id}
            type="button"
            data-tool={t.id}
            className={`hq-tile${connected.has(t.id) ? " cx" : ""}${current === t.id ? " on" : ""}`}
            style={tileStyle(t)}
            title={t.name}
            aria-label={t.name}
            aria-pressed={current === t.id}
            onClick={() => onOpen(t.id)}
          >
            <TileFace tool={t} />
            <span className="ok" aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}
