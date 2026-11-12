"use client";

import type { AgentId } from "@/data/agents";
import { ROOMS, type Room, type RoomId } from "@/data/rooms";
import { ICONS, SIGNS, type SignStyle } from "@/data/signs";
import { HH, P, type Pt } from "@/engine/iso";
import { shade } from "@/engine/pixel";
import { isBottomRoom } from "@/engine/world";
import type { AgentState } from "@/sim/source";
import { AGENT_BY_ID } from "./agentInfo";
import { useTick } from "./hooks";

/** Salles dont l'enseigne a un halo néon. */
const GLOW: ReadonlySet<RoomId> = new Set<RoomId>(["reseaux", "ia", "ceo", "veille"]);
const PATTERNS = new Set(["check", "rainbow", "stripes"]);

/** Point de scène de l'enseigne : centre de la salle, relevé de h × 6 + 18 px (20 px pour les salles du bas). */
export function signAnchor(r: Room): Pt {
  const [x, y, w, h] = r.rect;
  const [px, py] = P(x + w / 2, y + h / 2);
  return [px, py - (isBottomRoom(r) ? 20 : h * HH + 18)];
}

/** Salle qui contient le point (x, y) de la grille, ou null (couloir). */
export function roomAt(x: number, y: number): RoomId | null {
  const r = ROOMS.find(({ rect: [rx, ry, w, h] }) => x >= rx && x <= rx + w && y >= ry && y <= ry + h);
  return r ? r.id : null;
}

/** Icône 7 × 7 en SVG : `#` couleur du texte, `w` blanc, `o` accent. */
function SignIcon({ s }: { s: SignStyle }) {
  if (!s.i) return null;
  const pal: Record<string, string> = { "#": s.fg, w: "#ffffff", o: s.o ?? shade(s.fg, 0.7) };
  const cells: { x: number; y: number; c: string }[] = [];
  ICONS[s.i].forEach((row, y) =>
    [...row].forEach((v, x) => {
      if (v !== ".") cells.push({ x, y, c: pal[v] ?? s.fg });
    }),
  );
  return (
    <svg viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden="true">
      {cells.map((p) => (
        <rect key={`${p.x},${p.y}`} x={p.x} y={p.y} width={1} height={1} fill={p.c} />
      ))}
    </svg>
  );
}

export interface SignsProps {
  layout: { scale: number; offX: number; offY: number };
  /** Salle à faire clignoter ; `n` change à chaque demande pour relancer l'animation. */
  pulse: { room: RoomId; n: number } | null;
  /**
   * Agents survolés ou sélectionnés : l'enseigne de la salle où ils se trouvent s'estompe,
   * pour ne pas cacher l'étiquette de prénom dessinée par le canvas.
   */
  dimFor?: readonly AgentId[];
  /** Positions en direct (sinon : salle du poste). */
  agents?: () => readonly AgentState[];
}

/** Enseignes HTML au-dessus des salles, nettes à toutes les échelles (pointer-events: none). */
export function Signs({ layout, pulse, dimFor = [], agents }: SignsProps) {
  const { scale, offX, offY } = layout;
  // l'agent marche : on relit sa salle quatre fois par seconde tant qu'il y en a un
  useTick(dimFor.length ? 250 : 0);
  const dimmed = new Set<RoomId>();
  for (const id of dimFor) {
    const s = agents?.().find((a) => a.id === id);
    const room = s ? (s.hidden ? null : roomAt(s.x, s.y)) : (AGENT_BY_ID.get(id)?.room ?? null);
    if (room) dimmed.add(room);
  }
  return (
    <div className="hq-signs" aria-hidden="true" style={{ "--s": scale.toFixed(3) } as React.CSSProperties}>
      {ROOMS.map((r) => {
        const s = SIGNS[r.id];
        const [ax, ay] = signAnchor(r);
        const pattern = PATTERNS.has(s.bd) ? ` b-${s.bd}` : "";
        const pulsing = pulse?.room === r.id;
        const style = {
          left: `${((ax + offX) * scale).toFixed(1)}px`,
          top: `${((ay + offY) * scale).toFixed(1)}px`,
          "--fg": s.fg,
          ...(pattern ? {} : { "--bd": s.bd }),
        } as React.CSSProperties;
        return (
          <div
            // une nouvelle clé relance l'animation de clignotement
            key={pulsing ? `${r.id}:${pulse.n}` : r.id}
            data-room={r.id}
            className={`hq-sign${pattern}${GLOW.has(r.id) ? " glow" : ""}${pulsing ? " pulse" : ""}${dimmed.has(r.id) ? " dim" : ""}`}
            style={style}
          >
            <div className="in" style={{ "--bg": s.bg, "--fg": s.fg } as React.CSSProperties}>
              <SignIcon s={s} />
              {s.t && <span>{s.t}</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
