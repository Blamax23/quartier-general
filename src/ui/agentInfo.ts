import { AGENTS, type AgentDef, type AgentId } from "@/data/agents";
import { PROFILES } from "@/data/profiles";
import { ROOMS, type Room, type RoomId, type Wing } from "@/data/rooms";
import { TOOLS, type Tool, type ToolId } from "@/data/tools";
import type { AgentState } from "@/sim/source";

export const AGENT_BY_ID = new Map<AgentId, AgentDef>(AGENTS.map((a) => [a.id, a]));
export const ROOM_BY_ID = new Map<RoomId, Room>(ROOMS.map((r) => [r.id, r]));
export const TOOL_BY_ID = new Map<ToolId, Tool>(TOOLS.map((t) => [t.id, t]));

/** Les deux ailes, dans l'ordre du plan, avec leur intitulé. */
export const WINGS: readonly { wing: Wing; label: string }[] = [
  { wing: "video", label: "Vidéo · Adrien" },
  { wing: "dev", label: "Dev · Maxime" },
];

export function roomOfAgent(id: AgentId): Room {
  return ROOM_BY_ID.get(AGENT_BY_ID.get(id)!.room)!;
}

export function wingOfAgent(id: AgentId): Wing {
  return roomOfAgent(id).wing as Wing;
}

/** Agents d'une aile, pôle par pôle dans l'ordre du plan. */
export function agentsOfWing(wing: Wing): AgentDef[] {
  return ROOMS.filter((r) => r.wing === wing && !r.common).flatMap((r) => AGENTS.filter((a) => a.room === r.id));
}

/** État du point de couleur : au poste, en rallye, ou en déplacement. */
export type DotState = "desk" | "away" | "walk";
export function dotState(s: AgentState | undefined): DotState {
  if (!s || s.state === "desk") return "desk";
  return s.state === "away" ? "away" : "walk";
}

/** Nombre total d'agents sous la responsabilité de `id` (directs et indirects). */
export function totalUnder(id: AgentId): number {
  return PROFILES[id].team.reduce((n, m) => n + 1 + totalUnder(m), 0);
}

/** Agents qui utilisent un logiciel, dans l'ordre des agents. */
export function usersOf(toolId: ToolId): AgentId[] {
  return AGENTS.filter((a) => PROFILES[a.id].tools.includes(toolId)).map((a) => a.id);
}

const COMMON_LABEL: Partial<Record<RoomId, string>> = {
  parking: "Parking",
  cafe: "Café",
  cuisine: "Cuisine",
  detente: "Détente",
  wc: "Toilettes",
  print: "Imprimante",
  box: "Box d’appel",
};

/** Nom affiché d'une salle : son rôle pour un pôle, un libellé pour un espace commun. */
export function roomLabel(r: Room): string {
  return r.role ?? COMMON_LABEL[r.id] ?? r.id;
}

export const CONNECTOR_LABEL: Record<Tool["connector"], string> = {
  officiel: "Officiel",
  api: "API à brancher",
  communautaire: "Communautaire",
};
