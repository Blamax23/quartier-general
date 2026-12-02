import { handleActionResult, type ActionResult } from "@/app/actionResult";
import { AGENTS, type AgentId, type Look } from "@/data/agents";
import { lookSchema } from "@/data/lookSchema";
import { validateName } from "@/data/names";
import type { ToolId } from "@/data/tools";
import type { OfficeStore } from "@/office/store";

/** Actions serveur utilisées par l'interface (injectables en test). */
export interface OfficeActions {
  renameAgent(agentId: string, name: string): Promise<ActionResult>;
  saveMyLook(look: unknown): Promise<ActionResult>;
  setToolConnected(toolId: string, connected: boolean): Promise<ActionResult>;
}

/** Actions serveur des missions (injectables en test ; jamais le déclencheur GitHub directement). */
export interface MissionActions {
  createMission(projectId: string, what: string, urgent: boolean, orderOnly: boolean): Promise<ActionResult>;
  decideMission(id: string, go: boolean): Promise<ActionResult>;
  retryMission(id: string): Promise<ActionResult>;
  kickMissions(): Promise<ActionResult>;
  /** Répondre à la question de son agent CEO (relance le tri). */
  replyMission(id: string, text: string): Promise<ActionResult>;
  /** Annuler une demande qui attend une réponse. */
  cancelMission(id: string): Promise<ActionResult>;
  /** Projets (compte de Maxime) : `id` nul pour en ajouter un ; `repo` vide = pas encore de dépôt. */
  saveProject(id: string | null, name: string, repo: string, defaultBranch: string): Promise<ActionResult>;
  setProjectHidden(id: string, hidden: boolean): Promise<ActionResult>;
}

/** Chaque commande renvoie null en cas de succès, sinon le message d'erreur à afficher. */
export interface OfficeCommands {
  rename(id: AgentId, name: string): Promise<string | null>;
  saveLook(look: Look): Promise<string | null>;
  setTool(toolId: ToolId, connected: boolean): Promise<string | null>;
}

const NETWORK_ERROR = "Enregistrement impossible, réessaie dans un instant.";

/**
 * Modifications optimistes : la valeur change aussitôt dans le store, puis l'action serveur
 * confirme (l'écho temps réel suivra) ou refuse, auquel cas l'ancienne valeur revient.
 */
export function createCommands(
  store: OfficeStore,
  actions: OfficeActions,
  navigate: (href: string) => void,
): OfficeCommands {
  async function run(undo: () => void, call: () => Promise<ActionResult>): Promise<string | null> {
    let result: ActionResult;
    try {
      result = await call();
    } catch {
      result = { ok: false, error: NETWORK_ERROR };
    }
    const error = handleActionResult(result, navigate);
    if (error) undo();
    return error;
  }

  return {
    async rename(id, name) {
      const others = AGENTS.filter((a) => a.id !== id).map((a) => store.getName(a.id));
      const v = validateName(name, others);
      if (!v.ok) return v.error;
      if (v.value === store.getName(id)) return null;
      const undo = store.setNameLocal(id, v.value);
      return run(undo, () => actions.renameAgent(id, v.value));
    },
    async saveLook(look) {
      const parsed = lookSchema.safeParse(look);
      if (!parsed.success) return "Apparence invalide.";
      const undo = store.setLookLocal(store.me.agentId, parsed.data);
      return run(undo, () => actions.saveMyLook(parsed.data));
    },
    async setTool(toolId, connected) {
      const undo = store.setConnectedLocal(toolId, connected);
      return run(undo, () => actions.setToolConnected(toolId, connected));
    },
  };
}
