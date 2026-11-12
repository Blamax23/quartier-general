import { AGENTS, type AgentId } from '@/data/agents';
import type { OverrideRow, ToolRow } from '@/office/customization';
import type { OfficeInit } from '@/office/store';

interface Read<T> {
  data: T | null;
  error: unknown;
}

export interface AccountRow {
  first_name: string;
  wing: string;
  agent_id: string;
}

export type OfficeLoad = { kind: 'ok'; init: OfficeInit } | { kind: 'missing' } | { kind: 'error' };

const AGENT_IDS: ReadonlySet<string> = new Set(AGENTS.map((a) => a.id));

/**
 * Résultat des trois lectures de la page d'accueil. Une erreur de lecture n'est jamais prise
 * pour un compte absent ni remplacée par des valeurs par défaut.
 */
export function readOffice(
  account: Read<AccountRow>,
  overrides: Read<OverrideRow[]>,
  tools: Read<ToolRow[]>,
): OfficeLoad {
  if (account.error || overrides.error || tools.error) return { kind: 'error' };
  const a = account.data;
  if (!a || !AGENT_IDS.has(a.agent_id) || (a.wing !== 'video' && a.wing !== 'dev')) return { kind: 'missing' };
  return {
    kind: 'ok',
    init: {
      me: { agentId: a.agent_id as AgentId, wing: a.wing, firstName: a.first_name },
      overrides: overrides.data ?? [],
      tools: tools.data ?? [],
    },
  };
}
