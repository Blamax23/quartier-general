"use client";

import { useEffect, useState } from "react";
import type { AgentId } from "@/data/agents";
import type { ToolId } from "@/data/tools";
import type { OfficeStore } from "@/office/store";
import { CONNECTOR_LABEL, TOOL_BY_ID, usersOf } from "./agentInfo";
import { useStoreVersion } from "./hooks";
import { ToolTile } from "./ToolsBar";

export interface ToolPopoverProps {
  toolId: ToolId;
  store: OfficeStore;
  /** Renvoie null si l'état est enregistré, sinon le message d'erreur. */
  onToggle(id: ToolId, connected: boolean): Promise<string | null>;
  onClose(): void;
  onOpenAgent(id: AgentId): void;
  /** Logo au-dessus de la tête des utilisateurs (renderer.setToolHighlight). */
  setToolHighlight(id: ToolId | null): void;
  style?: React.CSSProperties;
  /** Durée minimale de « Connexion… » / « Déconnexion… », pour que la démo se voie (ms). */
  connectDelay?: number;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Fenêtre d'un logiciel : état, connexion factice, badge du connecteur, agents qui l'utilisent. */
export function ToolPopover({ toolId, store, onToggle, onClose, onOpenAgent, setToolHighlight, style, connectDelay = 900 }: ToolPopoverProps) {
  useStoreVersion(store);
  /** Action en cours : l'état optimiste est déjà appliqué, on affiche l'attente. */
  const [pending, setPending] = useState<"connect" | "disconnect" | null>(null);
  const [error, setError] = useState<string | null>(null);

  // le parent remonte la fenêtre (clé) pour chaque logiciel : pending et error repartent de zéro
  useEffect(() => {
    setToolHighlight(toolId);
    return () => setToolHighlight(null);
  }, [toolId, setToolHighlight]);

  const tool = TOOL_BY_ID.get(toolId)!;
  const on = store.connected.has(toolId);
  const users = usersOf(toolId);

  async function toggle() {
    const next = !on;
    setError(null);
    setPending(next ? "connect" : "disconnect");
    const [err] = await Promise.all([onToggle(toolId, next), connectDelay > 0 ? wait(connectDelay) : null]);
    setPending(null);
    setError(err);
  }

  const label =
    pending === "connect" ? "Connexion…" : pending === "disconnect" ? "Déconnexion…" : on ? "✓ Connecté · Déconnecter" : `Connecter ${tool.name}`;
  // pendant l'attente, l'état affiché reste celui d'avant le clic
  const shownOn = pending ? pending === "disconnect" : on;
  const busy = pending !== null;

  return (
    <div className="hq-card hq-pop" role="dialog" aria-label={tool.name} style={style}>
      <button type="button" className="x" aria-label="Fermer" onClick={onClose}>
        ×
      </button>
      <div className="ph">
        <ToolTile tool={tool} className="big" />
        <div>
          <div className="nm">{tool.name}</div>
          <div className="cat">{tool.category}</div>
          <div className={`st${shownOn ? " ok" : ""}`}>
            <i />
            {shownOn ? "Connecté" : "Non connecté"}
          </div>
          <span className={`badge ${tool.connector}`}>{CONNECTOR_LABEL[tool.connector]}</span>
        </div>
      </div>
      <button type="button" className={`cbtn${busy ? " busy" : shownOn ? " done" : ""}`} disabled={busy} onClick={toggle}>
        {label}
      </button>
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <div className="note">Démo : aucune connexion réelle pour l’instant.</div>
      <h4 id={`users-${toolId}`}>
        Utilisé par {users.length} agent{users.length > 1 ? "s" : ""}
      </h4>
      <ul className="users" aria-label="Agents qui l’utilisent">
        {users.map((a) => (
          <li key={a}>
            <button type="button" onClick={() => onOpenAgent(a)}>
              <i style={{ background: store.getLook(a).shirt }} />
              {store.getName(a)}
            </button>
          </li>
        ))}
      </ul>
      {users.length > 0 && <div className="note">Ils sont signalés dans l’open space.</div>}
    </div>
  );
}
