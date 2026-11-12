"use client";

import type { AgentId } from "@/data/agents";
import { PROFILES } from "@/data/profiles";
import { ROOMS, type RoomId } from "@/data/rooms";
import type { OfficeStore } from "@/office/store";
import type { AgentState, OfficeEvent } from "@/sim/source";
import { AGENT_BY_ID, WINGS, agentsOfWing, dotState, roomLabel } from "./agentInfo";
import { hhmm, useStoreVersion, useTick } from "./hooks";

type Agents = () => readonly AgentState[];

export interface TeamMenuProps {
  store: OfficeStore;
  agents: Agents;
  onOpenAgent(id: AgentId, opts?: { rename?: boolean }): void;
}

/** Équipe : agents par aile, point d'état ; crayon de renommage sur l'aile du compte. */
export function TeamMenu({ store, agents, onOpenAgent }: TeamMenuProps) {
  useStoreVersion(store);
  useTick(500);
  const byId = new Map(agents().map((a) => [a.id, a]));
  return (
    <div className="hq-card hq-menu" role="menu" aria-label="Équipe">
      {WINGS.map(({ wing, label }) => (
        <div key={wing} role="group" aria-label={label}>
          <h5>{label}</h5>
          {agentsOfWing(wing).map((a) => {
            const name = store.getName(a.id);
            return (
              <div className="row" key={a.id}>
                <button type="button" role="menuitem" className="it" onClick={() => onOpenAgent(a.id)}>
                  <i className="dot" data-state={dotState(byId.get(a.id))} />
                  <span>{name}</span>
                  <small>{PROFILES[a.id].title}</small>
                </button>
                {wing === store.me.wing && (
                  <button
                    type="button"
                    className="pen"
                    aria-label={`Renommer ${name}`}
                    title="Renommer"
                    onClick={() => onOpenAgent(a.id, { rename: true })}
                  >
                    ✎
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export interface PolesMenuProps {
  agents: Agents;
  onPulseRoom(id: RoomId): void;
}

/** Pôles : « x/y au poste » par pôle, puis les espaces communs ; un clic fait clignoter la salle. */
export function PolesMenu({ agents, onPulseRoom }: PolesMenuProps) {
  useTick(500);
  const list = agents();
  const count = (room: RoomId) => {
    const inRoom = list.filter((s) => AGENT_BY_ID.get(s.id)?.room === room);
    return `${inRoom.filter((s) => s.state === "desk").length}/${inRoom.length} au poste`;
  };
  const item = (id: RoomId, color: string, label: string, small?: string) => (
    <button key={id} type="button" role="menuitem" className="it" onClick={() => onPulseRoom(id)}>
      <i style={{ background: color }} />
      <span>{label}</span>
      {small && <small>{small}</small>}
    </button>
  );
  return (
    <div className="hq-card hq-menu" role="menu" aria-label="Pôles">
      {WINGS.map(({ wing }) => (
        <div key={wing} role="group" aria-label={wing === "video" ? "Aile vidéo" : "Aile dev"}>
          <h5>{wing === "video" ? "Aile vidéo" : "Aile dev"}</h5>
          {ROOMS.filter((r) => r.wing === wing && !r.common).map((r) => item(r.id, r.color, roomLabel(r), count(r.id)))}
        </div>
      ))}
      <div role="group" aria-label="Espaces communs">
        <h5>Espaces communs</h5>
        {ROOMS.filter((r) => r.common).map((r) => item(r.id, r.color, roomLabel(r)))}
      </div>
    </div>
  );
}

/** Journal : les derniers événements de travail, jamais les pauses. */
export function JournalMenu({ events }: { events: readonly OfficeEvent[] }) {
  const work = events.filter((e) => e.kind === "work");
  return (
    <div className="hq-card hq-menu" role="region" aria-label="Journal">
      {work.length === 0 ? (
        <div className="log">Aucune activité de travail pour l’instant.</div>
      ) : (
        <ul className="logs">
          {work.map((e, i) => (
            <li className="log" key={`${e.at.getTime()}-${i}`}>
              <b>{hhmm(e.at)}</b>
              {e.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
