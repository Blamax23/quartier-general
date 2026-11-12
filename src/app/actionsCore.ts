import type { SupabaseClient } from '@supabase/supabase-js';
import { AGENTS } from '@/data/agents';
import { TOOLS } from '@/data/tools';
import { lookSchema } from '@/data/lookSchema';
import { validateName } from '@/data/names';
import type { ActionResult } from './actionResult';

const EXPIRED: ActionResult = { ok: false, status: 401, error: 'Session expirée, reconnecte-toi.' };

export function mapDbError(err: { code?: string; message?: string }): ActionResult {
  if (err.code === '42501') return { ok: false, status: 403, error: "Tu n'as pas le droit de faire cette modification." };
  if (err.code === '23505') return { ok: false, status: 409, error: 'Ce prénom est déjà pris.' };
  return { ok: false, error: "Enregistrement impossible, réessaie dans un instant." };
}

async function currentUserId(db: SupabaseClient): Promise<string | null> {
  const { data } = await db.auth.getUser();
  return data.user?.id ?? null;
}

export async function renameAgentCore(db: SupabaseClient, agentId: string, name: string): Promise<ActionResult> {
  const uid = await currentUserId(db);
  if (!uid) return EXPIRED;
  if (typeof agentId !== 'string' || typeof name !== 'string') return { ok: false, error: 'Requête invalide.' };
  if (!AGENTS.some((a) => a.id === agentId)) return { ok: false, error: 'Agent inconnu.' };

  const { data: rows, error: readErr } = await db.from('agent_overrides').select('agent_id, name');
  if (readErr) return mapDbError(readErr);
  const stored = new Map<string, string | null>((rows ?? []).map((r) => [r.agent_id as string, r.name as string | null]));
  const others = AGENTS.filter((a) => a.id !== agentId).map((a) => stored.get(a.id) ?? a.defaultName);

  const v = validateName(name, others);
  if (!v.ok) return { ok: false, error: v.error };

  const { data, error } = await db
    .from('agent_overrides')
    .update({ name: v.value, updated_by: uid })
    .eq('agent_id', agentId)
    .select('agent_id');
  if (error) {
    if (error.code === '42501') return { ok: false, status: 403, error: 'Tu ne peux renommer que les agents de ton aile.' };
    return mapDbError(error);
  }
  if (!data || data.length === 0) return { ok: false, status: 403, error: 'Tu ne peux renommer que les agents de ton aile.' };
  return { ok: true };
}

export async function saveMyLookCore(db: SupabaseClient, look: unknown): Promise<ActionResult> {
  const uid = await currentUserId(db);
  if (!uid) return EXPIRED;
  const parsed = lookSchema.safeParse(look);
  if (!parsed.success) return { ok: false, error: 'Apparence invalide.' };

  const { data: account } = await db.from('accounts').select('agent_id').eq('user_id', uid).maybeSingle();
  if (!account) return { ok: false, status: 403, error: 'Compte inconnu.' };

  const { data, error } = await db
    .from('agent_overrides')
    .update({ look: parsed.data, updated_by: uid })
    .eq('agent_id', account.agent_id as string)
    .select('agent_id');
  if (error) return mapDbError(error);
  if (!data || data.length === 0) return { ok: false, status: 403, error: 'Tu ne peux modifier que ton propre avatar.' };
  return { ok: true };
}

export async function setToolConnectedCore(db: SupabaseClient, toolId: string, connected: boolean): Promise<ActionResult> {
  const uid = await currentUserId(db);
  if (!uid) return EXPIRED;
  if (!TOOLS.some((t) => t.id === toolId) || typeof connected !== 'boolean') return { ok: false, error: 'Logiciel inconnu.' };
  const { error } = await db
    .from('tool_connections')
    .upsert({ tool_id: toolId, connected, updated_by: uid, updated_at: new Date().toISOString() });
  if (error) return mapDbError(error);
  return { ok: true };
}
