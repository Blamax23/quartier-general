import catalog from "../../runner/connectors.json";
import type { AgentId } from "./agents";
import type { ToolId } from "./tools";

/**
 * Connecteurs réels des agents, lus dans le catalogue du runner (runner/connectors.json, la seule
 * source). Le QG n'en affiche que la description : l'état « branché » vient du runner, qui le
 * rapporte à chaque run (table tool_connections).
 */
export interface ConnectorInfo {
  tool: ToolId;
  /** Secret à créer dans qg-runner (Settings → Secrets and variables → Actions). */
  secret: string;
  access: "lecture" | "ecriture";
  agents: AgentId[];
}

type RawConnector = { tool?: unknown; secret?: unknown; access?: unknown; agents?: unknown };

const AGENTS = new Set(["maxime", "lea", "noah", "jules"]);

function toInfo(c: RawConnector): ConnectorInfo | null {
  if (typeof c.tool !== "string" || typeof c.secret !== "string") return null;
  if (c.access !== "lecture" && c.access !== "ecriture") return null;
  if (!Array.isArray(c.agents) || !c.agents.every((a) => typeof a === "string" && AGENTS.has(a))) return null;
  return { tool: c.tool as ToolId, secret: c.secret, access: c.access, agents: c.agents as AgentId[] };
}

export const CONNECTORS: ReadonlyMap<ToolId, ConnectorInfo> = new Map(
  ((catalog as { connectors?: RawConnector[] }).connectors ?? [])
    .map(toInfo)
    .filter((c): c is ConnectorInfo => c !== null)
    .map((c) => [c.tool, c]),
);

export const ACCESS_LABEL: Record<ConnectorInfo["access"], string> = {
  lecture: "lecture seule",
  ecriture: "lecture et écriture",
};
