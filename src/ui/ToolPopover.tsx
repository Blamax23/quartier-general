"use client";

import { useEffect } from "react";
import type { AgentId } from "@/data/agents";
import { ACCESS_LABEL, CONNECTORS, type ConnectorInfo } from "@/data/connectors";
import type { ToolId } from "@/data/tools";
import type { OfficeStore } from "@/office/store";
import { CONNECTOR_LABEL, TOOL_BY_ID, usersOf } from "./agentInfo";
import { useStoreVersion } from "./hooks";
import { ToolTile } from "./ToolsBar";

export interface ToolPopoverProps {
  toolId: ToolId;
  store: OfficeStore;
  onClose(): void;
  onOpenAgent(id: AgentId): void;
  /** Logo au-dessus de la tête des utilisateurs (renderer.setToolHighlight). */
  setToolHighlight(id: ToolId | null): void;
  style?: React.CSSProperties;
  /** Catalogue des connecteurs réels (injectable pour les tests). */
  connectors?: ReadonlyMap<ToolId, ConnectorInfo>;
}

/**
 * Fenêtre d'un logiciel : état réel du connecteur (rapporté par le runner), comment le brancher,
 * badge du type de connecteur, agents qui l'utilisent.
 */
export function ToolPopover({ toolId, store, onClose, onOpenAgent, setToolHighlight, style, connectors = CONNECTORS }: ToolPopoverProps) {
  useStoreVersion(store);

  useEffect(() => {
    setToolHighlight(toolId);
    return () => setToolHighlight(null);
  }, [toolId, setToolHighlight]);

  const tool = TOOL_BY_ID.get(toolId)!;
  const on = store.connected.has(toolId);
  const users = usersOf(toolId);
  const connector = connectors.get(toolId);
  const nameOf = (id: AgentId) => store.getName(id);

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
          <div className={`st${on ? " ok" : ""}`}>
            <i />
            {on ? "Branché" : "Pas branché"}
          </div>
          <span className={`badge ${tool.connector}`}>{CONNECTOR_LABEL[tool.connector]}</span>
        </div>
      </div>
      {connector ? (
        <div className="conn">
          <p>
            Connecteur en {ACCESS_LABEL[connector.access]}, pour {connector.agents.map(nameOf).join(", ")}.
          </p>
          {on ? (
            <p className="note">Vérifié par le runner lors de la dernière mission de ces agents.</p>
          ) : (
            <p className="note">
              Pour le brancher, crée le secret <code>{connector.secret}</code> dans qg-runner (Settings → Secrets and variables →
              Actions). L’état passera à « Branché » à la prochaine mission.
            </p>
          )}
        </div>
      ) : (
        <p className="note">Pas encore de connecteur pour les agents : il faudra l’ajouter au catalogue du runner.</p>
      )}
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
