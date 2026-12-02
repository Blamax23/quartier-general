import type { SupabaseClient } from '@supabase/supabase-js';
import { AGENTS } from '@/data/agents';
import { TOOLS } from '@/data/tools';
import { lookSchema } from '@/data/lookSchema';
import { validateName } from '@/data/names';
import { MISSION_NOT_STARTED, type ActionResult } from './actionResult';
import type { Dispatch } from '@/lib/github/dispatch';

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

const NOT_STARTED = MISSION_NOT_STARTED;

function mapMissionError(err: { code?: string; message?: string }, forbidden: string): ActionResult {
  if (err.code === '42501') return { ok: false, status: 403, error: forbidden };
  if (err.code === 'P0001' && err.message) return { ok: false, error: err.message };
  return mapDbError(err);
}

type Claimed = { id: string; token: string; mode?: 'triage' | 'dev' };

/** Lance chaque mission ; en cas d'échec, la signale à la base. Renvoie vrai si tout est parti. */
async function dispatchAll(db: SupabaseClient, dispatch: Dispatch, rows: Claimed[], mode?: 'triage' | 'dev'): Promise<ActionResult> {
  let allOk = true;
  for (const row of rows) {
    const started = await dispatch({ missionId: row.id, token: row.token, mode: mode ?? row.mode ?? 'dev' });
    if (!started) {
      allOk = false;
      await db.rpc('mission_dispatch_failed', { p_id: row.id });
    }
  }
  return allOk ? { ok: true } : { ok: false, error: NOT_STARTED };
}

export async function createMissionCore(
  db: SupabaseClient, dispatch: Dispatch, projectId: string, what: string, urgent: boolean, orderOnly: boolean,
): Promise<ActionResult> {
  const uid = await currentUserId(db);
  if (!uid) return EXPIRED;
  if (typeof projectId !== 'string' || typeof what !== 'string' || typeof urgent !== 'boolean' || typeof orderOnly !== 'boolean') {
    return { ok: false, error: 'Requête invalide.' };
  }
  const text = what.trim();
  if (text.length < 3 || text.length > 2000) return { ok: false, error: 'La demande doit faire entre 3 et 2000 caractères.' };

  const { data: projects, error: readErr } = await db.from('projects').select('id');
  if (readErr) return mapDbError(readErr);
  if (!(projects ?? []).some((p) => p.id === projectId)) return { ok: false, error: 'Projet inconnu.' };

  const { data, error } = await db.rpc('mission_create', {
    p_project: projectId, p_what: text, p_urgent: urgent, p_order_only: orderOnly,
  });
  if (error) return mapMissionError(error, 'Compte inconnu, reconnecte-toi.');
  if (!data || data.length === 0) return { ok: false, error: "Enregistrement impossible, réessaie dans un instant." };
  return dispatchAll(db, dispatch, data as Claimed[], 'triage');
}

export async function decideMissionCore(db: SupabaseClient, dispatch: Dispatch, id: string, go: boolean): Promise<ActionResult> {
  const uid = await currentUserId(db);
  if (!uid) return EXPIRED;
  if (typeof id !== 'string' || typeof go !== 'boolean') return { ok: false, error: 'Requête invalide.' };
  const { data, error } = await db.rpc('mission_decide', { p_id: id, p_go: go });
  if (error) return mapMissionError(error, 'Seul Maxime peut décider.');
  return dispatchAll(db, dispatch, (data ?? []) as Claimed[], 'dev');
}

export async function retryMissionCore(db: SupabaseClient, dispatch: Dispatch, id: string): Promise<ActionResult> {
  const uid = await currentUserId(db);
  if (!uid) return EXPIRED;
  if (typeof id !== 'string') return { ok: false, error: 'Requête invalide.' };
  const { data, error } = await db.rpc('mission_retry', { p_id: id });
  if (error) return mapMissionError(error, 'Seul Maxime peut relancer.');
  return dispatchAll(db, dispatch, (data ?? []) as Claimed[]);
}

export async function replyMissionCore(db: SupabaseClient, dispatch: Dispatch, id: string, text: string): Promise<ActionResult> {
  const uid = await currentUserId(db);
  if (!uid) return EXPIRED;
  if (typeof id !== 'string' || typeof text !== 'string') return { ok: false, error: 'Requête invalide.' };
  const t = text.trim();
  if (t.length < 1 || t.length > 2000) return { ok: false, error: 'La réponse doit faire entre 1 et 2000 caractères.' };
  const { data, error } = await db.rpc('mission_reply', { p_id: id, p_text: t });
  if (error) return mapMissionError(error, "Seul l'auteur peut répondre.");
  return dispatchAll(db, dispatch, (data ?? []) as Claimed[], 'triage');
}

export async function cancelMissionCore(db: SupabaseClient, id: string): Promise<ActionResult> {
  const uid = await currentUserId(db);
  if (!uid) return EXPIRED;
  if (typeof id !== 'string') return { ok: false, error: 'Requête invalide.' };
  const { error } = await db.rpc('mission_cancel', { p_id: id });
  if (error) return mapMissionError(error, "Seuls l'auteur et Maxime peuvent annuler.");
  return { ok: true };
}

export async function saveProjectCore(
  db: SupabaseClient, id: string | null, name: string, repo: string, defaultBranch: string,
): Promise<ActionResult> {
  const uid = await currentUserId(db);
  if (!uid) return EXPIRED;
  if ((id !== null && typeof id !== 'string') || typeof name !== 'string' || typeof repo !== 'string' || typeof defaultBranch !== 'string') {
    return { ok: false, error: 'Requête invalide.' };
  }
  if (name.trim().length < 1 || name.trim().length > 60) return { ok: false, error: 'Le nom doit faire entre 1 et 60 caractères.' };
  const { error } = await db.rpc('project_save', {
    p_id: id, p_name: name.trim(), p_repo: repo.trim(), p_default_branch: defaultBranch.trim(),
  });
  if (error) return mapMissionError(error, 'Seul Maxime peut gérer les projets.');
  return { ok: true };
}

export async function setProjectHiddenCore(db: SupabaseClient, id: string, hidden: boolean): Promise<ActionResult> {
  const uid = await currentUserId(db);
  if (!uid) return EXPIRED;
  if (typeof id !== 'string' || typeof hidden !== 'boolean') return { ok: false, error: 'Requête invalide.' };
  const { error } = await db.rpc('project_set_hidden', { p_id: id, p_hidden: hidden });
  if (error) return mapMissionError(error, 'Seul Maxime peut gérer les projets.');
  return { ok: true };
}

export async function kickMissionsCore(db: SupabaseClient, dispatch: Dispatch): Promise<ActionResult> {
  const uid = await currentUserId(db);
  if (!uid) return EXPIRED;
  const { data, error } = await db.rpc('mission_kick');
  if (error) return mapMissionError(error, 'Compte inconnu, reconnecte-toi.');
  return dispatchAll(db, dispatch, (data ?? []) as Claimed[], 'dev');
}
