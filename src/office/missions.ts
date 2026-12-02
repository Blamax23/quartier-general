import { AGENTS, type AgentId } from '@/data/agents';
import { reportSchema, type LeadId, type MissionEventRow, type MissionRow, type MissionState } from '@/data/missions';
import type { ChainStep } from '@/sim/simulation';
import type { OfficeEvent } from '@/sim/types';
import { joinWhenAuthorized, payloadGuard, type RealtimeClient } from './customization';
import type { OfficeMe } from './store';

export interface MissionsStoreOptions {
  me: OfficeMe;
  getName(id: AgentId): string;
  playChain(steps: ChainStep[]): void;
  pushEvent(e: OfficeEvent): void;
}

export interface MissionsStore {
  /** Remplace les missions connues, sans jouer de trajet ni d'événement. */
  load(rows: MissionRow[]): void;
  /** Range une mission ; joue le trajet correspondant à un changement d'état. */
  applyMission(row: MissionRow): void;
  /** Ajoute au journal une étape de travail d'une mission. */
  applyEvent(row: MissionEventRow): void;
  /** Missions, plus récente d'abord, 50 au plus. */
  list(): MissionRow[];
  get(id: string): MissionRow | undefined;
  /** Missions qui attendent la décision de Maxime (0 pour tout autre agent). */
  pendingForMe(): number;
  subscribe(cb: () => void): () => void;
  version(): number;
}

const LIST_MAX = 50;
const WHAT_MAX = 60;
const AGENT_IDS: ReadonlySet<string> = new Set(AGENTS.map((a) => a.id));
const LEADS: ReadonlySet<string> = new Set<LeadId>(['lea', 'noah', 'jules']);

const asAgent = (id: string | null | undefined): AgentId | null => (id && AGENT_IDS.has(id) ? (id as AgentId) : null);
const asLead = (id: string | null | undefined): AgentId | null => (id && LEADS.has(id) && AGENT_IDS.has(id) ? (id as AgentId) : null);
const short = (what: string) => (what.length > WHAT_MAX ? `${what.slice(0, WHAT_MAX)}…` : what);

/** Un rapport jsonb mal formé est traité comme absent. */
function normalize(row: MissionRow): MissionRow {
  if (row.report == null) return { ...row, report: null };
  const parsed = reportSchema.safeParse(row.report);
  return { ...row, report: parsed.success ? parsed.data : null };
}

/**
 * Une mise à jour temps réel peut omettre les colonnes TOAST inchangées (what, cahier, report…) :
 * une clé `undefined` garde la valeur connue ; une valeur `null` la remplace.
 */
function mergeRow(prev: MissionRow, next: MissionRow): MissionRow {
  const merged: Record<string, unknown> = { ...prev };
  for (const [key, value] of Object.entries(next)) if (value !== undefined) merged[key] = value;
  return merged as unknown as MissionRow;
}

/** Trajets à jouer pour une mission passée de `prev` (undefined = inconnue) à `row.state`. */
function chainFor(prev: MissionState | undefined, row: MissionRow): ChainStep[] {
  const what = short(row.what);
  const author = asAgent(row.author_agent);
  const lead = asLead(row.lead);
  if (prev === undefined) {
    if (row.state === 'demandee' && author && author !== 'maxime') return [[author, 'maxime', `demande : ${what}`]];
    return [];
  }
  if (prev === row.state) return [];
  switch (row.state) {
    case 'en_cours': {
      const steps: ChainStep[] = [['maxime', 'victor', `à développer : ${what}`]];
      if (lead) steps.push(['victor', lead, what]);
      return steps;
    }
    case 'terminee':
    case 'echouee': {
      // ordre-test : aucun lead n'a travaillé, l'agent de Maxime rend seulement compte à l'auteur
      if (row.order_only) {
        if (!author || author === 'maxime') return [];
        return [['maxime', author, row.state === 'terminee' ? `ordre bien reçu : ${what}` : `ordre non reçu : ${what}`]];
      }
      const steps: ChainStep[] = [];
      if (lead) steps.push([lead, 'maxime', `compte rendu : ${what}`]);
      if (author && author !== 'maxime') {
        steps.push(['maxime', author, row.state === 'terminee' ? `c'est prêt : ${what}` : `ça n'a pas marché : ${what}`]);
      }
      return steps;
    }
    case 'refusee':
      return author && author !== 'maxime' ? [['maxime', author, `refusée : ${what}`]] : [];
    default:
      return [];
  }
}

export function createMissionsStore(opts: MissionsStoreOptions): MissionsStore {
  const byId = new Map<string, MissionRow>();
  let sorted: MissionRow[] = [];
  let ver = 0;
  const subs = new Set<() => void>();
  const notify = () => {
    sorted = [...byId.values()].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, LIST_MAX);
    ver++;
    for (const cb of [...subs]) cb();
  };

  return {
    load(rows) {
      byId.clear();
      for (const r of rows) byId.set(r.id, normalize(r));
      notify();
    },
    applyMission(raw) {
      const prev = byId.get(raw.id);
      const row = normalize(prev ? mergeRow(prev, raw) : raw);
      // une relecture plus ancienne que la ligne connue ne doit ni revenir en arrière ni rejouer un trajet
      if (prev && Date.parse(row.last_activity_at) < Date.parse(prev.last_activity_at)) return;
      byId.set(row.id, row);
      const steps = chainFor(prev?.state, row);
      if (steps.length) opts.playChain(steps);
      notify();
    },
    applyEvent(row) {
      const agent = asAgent(row.agent_id);
      if (!agent) return;
      opts.pushEvent({ at: new Date(row.at), kind: 'work', text: `🛠 ${opts.getName(agent)} ${row.text}` });
    },
    list: () => sorted,
    get: (id) => byId.get(id),
    pendingForMe() {
      if (opts.me.agentId !== 'maxime') return 0;
      let count = 0;
      for (const m of byId.values()) if (m.state === 'en_attente_maxime') count++;
      return count;
    },
    subscribe(cb) {
      subs.add(cb);
      return () => {
        subs.delete(cb);
      };
    },
    version: () => ver,
  };
}

/** Client Supabase (ou faux client des tests) : temps réel et relecture des missions. */
export interface MissionsClient extends RealtimeClient {
  from(table: string): {
    select(columns: string): {
      order(column: string, o: { ascending: boolean }): {
        limit(n: number): PromiseLike<{ data: unknown[] | null; error: unknown }>;
      };
    };
  };
}

type VisibilityDoc = Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;

export interface MissionsRealtimeOptions {
  /** Document observé pour `visibilitychange` (injectable pour les tests). */
  doc?: VisibilityDoc | null;
}

/**
 * S'abonne aux missions et à leurs événements. À chaque reconnexion et quand l'onglet
 * redevient visible, les 50 dernières missions sont relues et repassées par `applyMission` :
 * un changement d'état manqué pendant la coupure est joué.
 */
export function subscribeMissions(
  client: MissionsClient,
  store: Pick<MissionsStore, 'applyMission' | 'applyEvent'>,
  opts: MissionsRealtimeOptions = {},
): () => void {
  const channel = client.channel('qg-missions');
  const usable = payloadGuard('qg-missions');
  let closed = false;
  for (const event of ['INSERT', 'UPDATE']) {
    channel.on('postgres_changes', { event, schema: 'public', table: 'missions' }, (p) => {
      if (!closed && usable(p, 'id')) store.applyMission(p.new as unknown as MissionRow);
    });
  }
  channel.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mission_events' }, (p) => {
    if (!closed && usable(p, 'id')) store.applyEvent(p.new as unknown as MissionEventRow);
  });

  let running = false;
  let again = false;
  const catchUp = async () => {
    if (closed) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      do {
        again = false;
        const { data, error } = await client
          .from('missions')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(LIST_MAX);
        if (error) throw error;
        if (closed) return;
        // plus ancienne d'abord, pour que les trajets suivent l'ordre des demandes
        for (const row of [...((data ?? []) as MissionRow[])].reverse()) store.applyMission(row);
      } while (again && !closed);
    } catch (e) {
      console.warn('[QG] missions : relecture impossible', e);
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
  doc?.addEventListener('visibilitychange', onVisible);

  return () => {
    closed = true;
    doc?.removeEventListener('visibilitychange', onVisible);
    client.removeChannel(channel);
  };
}
