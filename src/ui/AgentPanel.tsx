"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { AgentId } from "@/data/agents";
import { PROFILES } from "@/data/profiles";
import { SIGNS } from "@/data/signs";
import type { ToolId } from "@/data/tools";
import type { OfficeStore } from "@/office/store";
import type { AgentState } from "@/sim/source";
import { AvatarCanvas } from "./AvatarCanvas";
import { MissionForm, type MissionFormProps } from "./MissionForm";
import { TOOL_BY_ID, dotState, roomOfAgent, totalUnder, wingOfAgent } from "./agentInfo";
import { useStoreVersion, useTick } from "./hooks";
import { ToolTile } from "./ToolsBar";

export interface AgentPanelProps {
  id: AgentId;
  store: OfficeStore;
  agents: () => readonly AgentState[];
  /** Ouvre directement le champ de renommage (crayon du menu Équipe). Le parent remonte la fiche (clé) à chaque ouverture. */
  startRenaming?: boolean;
  onClose(): void;
  onOpenAgent(id: AgentId): void;
  onOpenTool(id: ToolId): void;
  /** Renvoie null si le renommage est accepté, sinon le message d'erreur. */
  onRename(id: AgentId, name: string): Promise<string | null>;
  onEditLook(): void;
  /**
   * Écrire à son propre agent (Maxime ou Adrien), sur sa fiche seulement. `onOpen` est appelé
   * à l'ouverture de sa fiche (relit les projets).
   */
  mission?: Omit<MissionFormProps, "to" | "agentId"> & { onOpen?(): void };
}

/** Bouton vers la fiche d'un collègue (responsable, équipe). */
function Who({ id, store, onOpen }: { id: AgentId; store: OfficeStore; onOpen(id: AgentId): void }) {
  return (
    <button type="button" className="who" onClick={() => onOpen(id)}>
      <i style={{ background: store.getLook(id).shirt }} />
      <span>{store.getName(id)}</span>
      <small>{PROFILES[id].title}</small>
    </button>
  );
}

/** État en direct, relu deux fois par seconde. */
function Live({ id, agents }: { id: AgentId; agents: () => readonly AgentState[] }) {
  useTick(500);
  const s = agents().find((a) => a.id === id);
  return (
    <div className="live">
      <span className="dot" data-state={dotState(s)} />
      <span>{s?.activity ?? "Au poste"}</span>
    </div>
  );
}

function RenameForm({ current, onSubmit, onCancel }: { current: string; onSubmit(name: string): void; onCancel(): void }) {
  const [value, setValue] = useState(current);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.select(), []);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit(value);
  };
  return (
    <form className="rename" onSubmit={submit}>
      <input
        ref={input}
        aria-label="Nouveau prénom"
        value={value}
        maxLength={16}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onCancel();
        }}
      />
      <button type="submit">Enregistrer</button>
      <button type="button" onClick={onCancel}>
        Annuler
      </button>
    </form>
  );
}

/** Fiche agent : avatar, poste, activité, job, compétences, outils, responsable et équipe. */
export function AgentPanel(props: AgentPanelProps) {
  const { id, store, agents, onClose, onOpenAgent, onOpenTool, onRename, onEditLook, mission } = props;
  useStoreVersion(store);
  const [renaming, setRenaming] = useState(Boolean(props.startRenaming));
  const [error, setError] = useState<string | null>(null);

  const p = PROFILES[id];
  const room = roomOfAgent(id);
  const wing = wingOfAgent(id);
  const canRename = wing === store.me.wing;
  const isMe = store.me.agentId === id;
  const name = store.getName(id);
  const pole = (SIGNS[room.id].t || room.id).replace("ADRIEN · CEO", "DIRECTION");
  const total = totalUnder(id);
  const n = p.team.length;
  const writable = isMe && mission !== undefined;
  const onMissionOpen = mission?.onOpen;
  useEffect(() => {
    if (writable) onMissionOpen?.();
  }, [writable, onMissionOpen]);
  const charge = `À SA CHARGE${n ? ` · ${n} DIRECT${n > 1 ? "S" : ""}${total > n ? ` · ${total} AU TOTAL` : ""}` : ""}`;

  async function rename(value: string) {
    setError(null);
    setRenaming(false);
    // optimiste : le nouveau prénom s'affiche tout de suite ; un refus le remet et s'explique ici
    const err = await onRename(id, value);
    if (err) setError(err);
  }

  return (
    <aside className="hq-panel" aria-label="Fiche agent">
      <button type="button" className="x" aria-label="Fermer" onClick={onClose}>
        ×
      </button>
      <div className="hd">
        <AvatarCanvas look={store.getLook(id)} />
        <div className="info">
          {renaming ? (
            <RenameForm current={name} onSubmit={rename} onCancel={() => (setRenaming(false), setError(null))} />
          ) : (
            <div className="nmrow">
              <h2 className="nm">{name}</h2>
              {canRename && (
                <button type="button" className="pen" aria-label="Renommer" title="Renommer" onClick={() => setRenaming(true)}>
                  ✎
                </button>
              )}
            </div>
          )}
          {error && (
            <p className="err" role="alert">
              {error}
            </p>
          )}
          <div className="tt">{p.title}</div>
          <span className="pl" style={{ background: room.color }}>
            {wing === "video" ? "Aile vidéo" : "Aile dev"} · {pole}
          </span>
          <Live id={id} agents={agents} />
        </div>
      </div>
      {isMe && (
        <button type="button" className="cbtn mine" onClick={onEditLook}>
          Modifier mon avatar
        </button>
      )}
      {writable && <MissionForm to={name} agentId={id} {...mission} />}

      <h4>Son job</h4>
      <p>{p.job}</p>

      <h4>Compétences</h4>
      <div className="chips">
        {p.skills.map((s) => (
          <span className="chip" key={s}>
            {s}
          </span>
        ))}
      </div>

      <h4 id={`tools-${id}`}>Outils utilisés</h4>
      <ul className="tools" aria-labelledby={`tools-${id}`}>
        {p.tools.map((t) => {
          const tool = TOOL_BY_ID.get(t)!;
          const on = store.connected.has(t);
          return (
            <li key={t}>
              <button type="button" className="tool" onClick={() => onOpenTool(t)}>
                <span className="tl">
                  <ToolTile tool={tool} className="mini" />
                  <span>{tool.name}</span>
                </span>
                <em className={on ? "ok" : ""}>{on ? "Connecté" : "À connecter"}</em>
              </button>
            </li>
          );
        })}
      </ul>

      <h4>Rattaché à</h4>
      {p.boss ? (
        <Who id={p.boss} store={store} onOpen={onOpenAgent} />
      ) : (
        <div className="none">Personne : il dirige l’aile {wing === "video" ? "vidéo" : "dev"}.</div>
      )}

      <h4>{charge}</h4>
      {n ? p.team.map((m) => <Who key={m} id={m} store={store} onOpen={onOpenAgent} />) : <div className="none">Aucun agent sous sa responsabilité.</div>}
    </aside>
  );
}
