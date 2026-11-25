import type { AgentDef, AgentId, Look } from '@/data/agents';
import { lookSchema } from '@/data/lookSchema';

export interface OverrideRow {
  agent_id: string;
  wing: 'video' | 'dev';
  name: string | null;
  look: unknown | null;
}

export interface ToolRow {
  tool_id: string;
  connected: boolean;
}

export type RowChange =
  | { table: 'agent_overrides'; row: OverrideRow }
  | { table: 'tool_connections'; row: ToolRow };

const partialLookSchema = lookSchema.partial().extend({ extras: lookSchema.shape.extras.partial().optional() });

/** Fusionne un look partiel stocké sur le look par défaut ; un look mal formé est ignoré. */
export function mergeLook(base: Look, stored: unknown): Look {
  if (stored == null) return base;
  const parsed = partialLookSchema.safeParse(stored);
  if (!parsed.success) return base;
  const { extras, ...rest } = parsed.data;
  const defined = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
  return { ...base, ...defined, extras: { ...base.extras, ...(extras ?? {}) } } as Look;
}

export function mergeOverrides(
  defs: AgentDef[],
  rows: OverrideRow[],
): { names: Record<AgentId, string>; looks: Record<AgentId, Look> } {
  const names = {} as Record<AgentId, string>;
  const looks = {} as Record<AgentId, Look>;
  for (const d of defs) {
    names[d.id] = d.defaultName;
    looks[d.id] = d.look;
  }
  for (const r of rows) {
    const def = defs.find((d) => d.id === r.agent_id);
    if (!def) continue;
    if (r.name) names[def.id] = r.name;
    looks[def.id] = mergeLook(def.look, r.look);
  }
  return { names, looks };
}

/** Charge utile postgres_changes : `errors` est rempli quand le serveur refuse la ligne (RLS, jeton anonyme…). */
export interface ChangePayload {
  new: Record<string, unknown>;
  errors?: unknown;
}

interface RealtimeChannel {
  on(type: 'postgres_changes', filter: Record<string, unknown>, cb: (payload: ChangePayload) => void): RealtimeChannel;
  subscribe(cb?: (status: string, err?: unknown) => void): unknown;
}
export interface RealtimeClient {
  channel(name: string): RealtimeChannel;
  removeChannel(channel: RealtimeChannel): unknown;
  /** Présents sur un vrai client Supabase : la session à transmettre au socket avant de rejoindre. */
  auth?: { getSession(): PromiseLike<{ data: { session: { access_token: string } | null } }> };
  realtime?: { setAuth(token?: string | null): PromiseLike<void> | void };
}

/**
 * Le socket temps réel fige le rôle d'un canal au moment où il le rejoint : rejoint avant que la
 * session (cookie) soit lue, il reste anonyme et chaque ligne arrive vide avec « Error 401 ».
 * On transmet donc le jeton de l'utilisateur avant de rejoindre ; supabase-js suit ensuite seul
 * les rafraîchissements (onAuthStateChange → realtime.setAuth, et à chaque heartbeat).
 * Renvoie null pour un client sans session (faux client des tests) : on rejoint tout de suite.
 */
export function authorizeRealtime(client: RealtimeClient): Promise<void> | null {
  const { auth, realtime } = client;
  if (typeof auth?.getSession !== 'function' || typeof realtime?.setAuth !== 'function') return null;
  return (async () => {
    const { data } = await auth.getSession();
    const token = data.session?.access_token;
    if (token) await realtime.setAuth(token);
  })();
}

/** Rejoint le canal une fois le socket autorisé ; rien si l'abonnement est fermé entre-temps. */
export function joinWhenAuthorized(client: RealtimeClient, join: () => void, isClosed: () => boolean): void {
  const ready = authorizeRealtime(client);
  if (!ready) return join();
  ready.then(
    () => {
      if (!isClosed()) join();
    },
    (e) => {
      console.warn('[QG] temps réel : session illisible, abonnement anonyme', e);
      if (!isClosed()) join();
    },
  );
}

/**
 * Filtre des charges utiles inutilisables (erreur serveur, ligne vide) : un seul avertissement
 * par abonnement, pour ne pas inonder la console si chaque ligne est refusée.
 */
export function payloadGuard(channelName: string): (p: ChangePayload | null | undefined, key: string) => p is ChangePayload {
  let warned = false;
  return (p, key): p is ChangePayload => {
    const errors = p?.errors;
    const failed = Array.isArray(errors) ? errors.length > 0 : errors != null && errors !== false && errors !== '';
    const row = p?.new;
    if (!failed && row && row[key] != null) return true;
    if (!warned) {
      warned = true;
      console.warn(`[QG] temps réel (${channelName}) : changement ignoré`, errors ?? 'ligne vide');
    }
    return false;
  };
}

/** Lecture des deux tables (client Supabase ou faux client des tests). */
export interface ReadClient {
  from(table: string): { select(columns: string): PromiseLike<{ data: unknown[] | null; error: unknown }> };
}

export interface Customizations {
  overrides: OverrideRow[];
  tools: ToolRow[];
}

const toOverride = (n: Record<string, unknown>): OverrideRow => ({
  agent_id: String(n.agent_id),
  wing: n.wing as 'video' | 'dev',
  name: (n.name as string | null) ?? null,
  look: n.look ?? null,
});
const toTool = (n: Record<string, unknown>): ToolRow => ({ tool_id: String(n.tool_id), connected: Boolean(n.connected) });

/** Relit toutes les personnalisations ; rejette si l'une des lectures échoue. */
export async function readCustomizations(db: ReadClient): Promise<Customizations> {
  const [o, t] = await Promise.all([
    db.from('agent_overrides').select('agent_id, wing, name, look'),
    db.from('tool_connections').select('tool_id, connected'),
  ]);
  if (o.error || t.error) throw new Error('Relecture des personnalisations impossible');
  return {
    overrides: ((o.data ?? []) as Record<string, unknown>[]).map(toOverride),
    tools: ((t.data ?? []) as Record<string, unknown>[]).map(toTool),
  };
}

type VisibilityDoc = Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;

export interface RealtimeOptions {
  /** Relecture complète, appliquée après une reconnexion et au retour sur l'onglet. */
  resync?: () => Promise<Customizations>;
  /** Document observé pour `visibilitychange` (injectable pour les tests). */
  doc?: VisibilityDoc | null;
}

/** Nombre maximal de relectures enchaînées quand des changements arrivent pendant la lecture. */
const RESYNC_TRIES = 3;

/**
 * S'abonne aux changements des deux tables. Avec `resync`, un onglet resté ouvert (veille,
 * coupure réseau) se remet à jour : à chaque SUBSCRIBED qui suit une reconnexion et quand
 * l'onglet redevient visible, les deux tables sont relues et chaque ligne est réappliquée.
 */
export function subscribeRealtime(client: RealtimeClient, onChange: (c: RowChange) => void, opts: RealtimeOptions = {}): () => void {
  const channel = client.channel('qg-customizations');
  const usable = payloadGuard('qg-customizations');
  let closed = false;
  /** Compteur de changements temps réel : une relecture croisée par l'un d'eux est refaite. */
  let gen = 0;
  const emit = (c: RowChange) => {
    gen++;
    onChange(c);
  };
  for (const event of ['INSERT', 'UPDATE']) {
    channel.on('postgres_changes', { event, schema: 'public', table: 'agent_overrides' }, (p) => {
      if (!closed && usable(p, 'agent_id')) emit({ table: 'agent_overrides', row: toOverride(p.new) });
    });
    channel.on('postgres_changes', { event, schema: 'public', table: 'tool_connections' }, (p) => {
      if (!closed && usable(p, 'tool_id')) emit({ table: 'tool_connections', row: toTool(p.new) });
    });
  }

  const resync = opts.resync;
  let running = false;
  let again = false;
  const catchUp = async () => {
    if (!resync || closed) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      do {
        again = false;
        let data: Customizations | null = null;
        for (let i = 0; i < RESYNC_TRIES && !closed; i++) {
          const g0 = gen;
          data = await resync();
          if (gen === g0) break;
        }
        if (closed || !data) return;
        for (const row of data.overrides) onChange({ table: 'agent_overrides', row });
        for (const row of data.tools) onChange({ table: 'tool_connections', row });
      } while (again && !closed);
    } catch (e) {
      console.warn('[QG] temps réel : relecture impossible', e);
    } finally {
      running = false;
    }
  };

  let subscribedOnce = false;
  joinWhenAuthorized(
    client,
    () =>
      channel.subscribe((status) => {
        if (status !== 'SUBSCRIBED') return;
        // le premier abonnement suit le rendu serveur ; les suivants sont des reconnexions
        if (subscribedOnce) void catchUp();
        subscribedOnce = true;
      }),
    () => closed,
  );

  const doc = opts.doc === undefined ? (typeof document === 'undefined' ? null : document) : opts.doc;
  const onVisible = () => {
    if (doc?.visibilityState === 'visible') void catchUp();
  };
  if (resync) doc?.addEventListener('visibilitychange', onVisible);

  return () => {
    closed = true;
    doc?.removeEventListener('visibilitychange', onVisible);
    client.removeChannel(channel);
  };
}
