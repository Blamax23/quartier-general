/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi } from 'vitest';
import type { AgentId } from '@/data/agents';
import type { MissionEventRow, MissionRow } from '@/data/missions';
import { createMissionsStore, subscribeMissions } from '@/office/missions';
import type { OfficeMe } from '@/office/store';

const maxime: OfficeMe = { agentId: 'maxime', wing: 'dev', firstName: 'Maxime' };
const adrien: OfficeMe = { agentId: 'adrien', wing: 'video', firstName: 'Adrien' };

let n = 0;
const mission = (over: Partial<MissionRow> = {}): MissionRow => ({
  id: `m${++n}`,
  created_at: new Date(Date.UTC(2026, 10, 14, 10, n)).toISOString(),
  created_by: null,
  author_agent: 'adrien',
  project_id: 'p1',
  what: 'un bouton export',
  urgent: false,
  order_only: false,
  questions_count: 0,
  state: 'demandee',
  size: null,
  lead: null,
  triage_reason: null,
  cahier: null,
  decided_by: null,
  decided_at: null,
  started_at: null,
  finished_at: null,
  pr_number: null,
  pr_url: null,
  preview_url: null,
  report: null,
  report_short: null,
  last_activity_at: '2026-11-14T10:00:00.000Z',
  ...over,
});

const event = (over: Partial<MissionEventRow> = {}): MissionEventRow => ({
  id: 1,
  mission_id: 'm1',
  at: '2026-11-14T10:05:00.000Z',
  agent_id: 'noah',
  text: 'écrit les tests',
  ...over,
});

function mk(me: OfficeMe = maxime, names: Partial<Record<AgentId, string>> = {}) {
  const playChain = vi.fn();
  const pushEvent = vi.fn();
  const store = createMissionsStore({
    me,
    getName: (id) => names[id] ?? id.charAt(0).toUpperCase() + id.slice(1),
    playChain,
    pushEvent,
  });
  return { store, playChain, pushEvent, names };
}

describe('createMissionsStore', () => {
  it('load does not play chains nor push events', () => {
    const { store, playChain, pushEvent } = mk();
    store.load([mission({ state: 'demandee' }), mission({ state: 'en_cours', lead: 'noah' })]);
    expect(playChain).not.toHaveBeenCalled();
    expect(pushEvent).not.toHaveBeenCalled();
    expect(store.list()).toHaveLength(2);
  });

  it('new demandee from adrien plays adrien → maxime', () => {
    const { store, playChain } = mk();
    store.applyMission(mission({ what: 'un bouton export' }));
    expect(playChain).toHaveBeenCalledWith([['adrien', 'maxime', 'demande : un bouton export']]);
  });

  it('a new mission that is not demandee plays nothing', () => {
    const { store, playChain } = mk();
    store.applyMission(mission({ state: 'en_cours', lead: 'noah' }));
    expect(playChain).not.toHaveBeenCalled();
  });

  it('en_cours plays maxime → victor → lead; terminee plays lead → maxime → author', () => {
    const { store, playChain } = mk();
    const m = mission({ state: 'acceptee', lead: 'noah', what: 'un export CSV' });
    store.load([m]);
    store.applyMission({ ...m, state: 'en_cours', last_activity_at: '2026-11-14T11:00:00.000Z' });
    expect(playChain).toHaveBeenLastCalledWith([
      ['maxime', 'victor', 'à développer : un export CSV'],
      ['victor', 'noah', 'un export CSV'],
    ]);
    store.applyMission({ ...m, state: 'terminee', last_activity_at: '2026-11-14T12:00:00.000Z' });
    expect(playChain).toHaveBeenLastCalledWith([
      ['noah', 'maxime', 'compte rendu : un export CSV'],
      ['maxime', 'adrien', "c'est prêt : un export CSV"],
    ]);
  });

  it('echouee says it did not work', () => {
    const { store, playChain } = mk();
    const m = mission({ state: 'en_cours', lead: 'jules', what: 'x' });
    store.load([m]);
    store.applyMission({ ...m, state: 'echouee' });
    expect(playChain).toHaveBeenCalledWith([
      ['jules', 'maxime', 'compte rendu : x'],
      ['maxime', 'adrien', "ça n'a pas marché : x"],
    ]);
  });

  it('maxime-authored mission skips the hop to the author', () => {
    const { store, playChain } = mk();
    const m = mission({ author_agent: 'maxime', state: 'en_cours', lead: 'lea', what: 'y' });
    store.applyMission({ ...m, state: 'demandee' });
    expect(playChain).not.toHaveBeenCalled();
    store.applyMission(m);
    store.applyMission({ ...m, state: 'terminee' });
    expect(playChain).toHaveBeenLastCalledWith([['lea', 'maxime', 'compte rendu : y']]);
  });

  it('null lead (R2): terminee/echouee play only maxime → author, nothing if maxime is the author', () => {
    const { store, playChain } = mk();
    const a = mission({ state: 'demandee', lead: null, what: 'z' });
    store.load([a]);
    store.applyMission({ ...a, state: 'echouee' });
    expect(playChain).toHaveBeenCalledWith([['maxime', 'adrien', "ça n'a pas marché : z"]]);
    playChain.mockClear();
    const b = mission({ author_agent: 'maxime', state: 'demandee', lead: null });
    store.load([b]);
    store.applyMission({ ...b, state: 'terminee' });
    expect(playChain).not.toHaveBeenCalled();
  });

  it('ordre only: terminee/echouee play only maxime → author (ordre reçu / non reçu), never the lead', () => {
    const { store, playChain } = mk();
    const a = mission({ order_only: true, state: 'demandee', lead: null, what: 'o' });
    store.load([a]);
    store.applyMission({ ...a, state: 'terminee', lead: 'noah', last_activity_at: '2026-11-14T12:00:00.000Z' });
    expect(playChain).toHaveBeenCalledWith([['maxime', 'adrien', 'ordre bien reçu : o']]);
    playChain.mockClear();
    const b = mission({ order_only: true, state: 'demandee', lead: null, what: 'p' });
    store.load([b]);
    store.applyMission({ ...b, state: 'echouee' });
    expect(playChain).toHaveBeenCalledWith([['maxime', 'adrien', 'ordre non reçu : p']]);
    playChain.mockClear();
    const c = mission({ order_only: true, author_agent: 'maxime', state: 'demandee', lead: null });
    store.load([c]);
    store.applyMission({ ...c, state: 'terminee', lead: 'lea' });
    expect(playChain).not.toHaveBeenCalled();
  });

  it('an invalid lead or unknown author plays no hop with them', () => {
    const { store, playChain } = mk();
    const m = mission({ author_agent: 'inconnu', state: 'acceptee', lead: 'lucas' as any, what: 'w' });
    store.load([m]);
    store.applyMission({ ...m, state: 'en_cours' });
    expect(playChain).toHaveBeenLastCalledWith([['maxime', 'victor', 'à développer : w']]);
    store.applyMission({ ...m, state: 'terminee' });
    expect(playChain).toHaveBeenCalledTimes(1);
    store.applyMission(mission({ author_agent: 'inconnu' }));
    expect(playChain).toHaveBeenCalledTimes(1);
  });

  it('same state twice plays nothing', () => {
    const { store, playChain } = mk();
    const m = mission({ state: 'en_cours', lead: 'noah' });
    store.load([m]);
    store.applyMission({ ...m });
    store.applyMission({ ...m, report_short: 'mis à jour' });
    expect(playChain).not.toHaveBeenCalled();
    expect(store.get(m.id)?.report_short).toBe('mis à jour');
  });

  it('ignores a row older than the one already known', () => {
    const { store, playChain } = mk();
    const m = mission({ state: 'terminee', lead: 'noah', last_activity_at: '2026-11-14T12:00:00.000Z' });
    store.load([m]);
    store.applyMission({ ...m, state: 'en_cours', last_activity_at: '2026-11-14T11:00:00.000Z' });
    expect(store.get(m.id)?.state).toBe('terminee');
    expect(playChain).not.toHaveBeenCalled();
  });

  it('merges a partial realtime UPDATE: undefined keys keep their previous values (TOAST)', () => {
    const { store, playChain } = mk();
    const m = mission({
      state: 'en_cours',
      lead: 'noah',
      what: 'un long texte',
      cahier: 'cahier',
      report: { summary: 'Fait.', files: [], to_verify: [], duration_s: 3 },
    });
    store.load([m]);
    const partial = { ...m, state: 'terminee', what: undefined, cahier: undefined, report: undefined } as unknown as MissionRow;
    store.applyMission(partial);
    const got = store.get(m.id)!;
    expect(got.state).toBe('terminee');
    expect(got.what).toBe('un long texte');
    expect(got.cahier).toBe('cahier');
    expect(got.report).toMatchObject({ summary: 'Fait.' });
    expect(playChain).toHaveBeenCalledWith([
      ['noah', 'maxime', 'compte rendu : un long texte'],
      ['maxime', 'adrien', "c'est prêt : un long texte"],
    ]);
    // une valeur null reçue remplace bien l'ancienne
    store.applyMission({ ...got, cahier: null });
    expect(store.get(m.id)?.cahier).toBeNull();
  });

  it('refusee plays maxime → author « refusée : what », nothing when maxime is the author', () => {
    const { store, playChain } = mk();
    const m = mission({ state: 'en_attente_maxime', what: 'une refonte' });
    store.load([m]);
    store.applyMission({ ...m, state: 'refusee' });
    expect(playChain).toHaveBeenCalledWith([['maxime', 'adrien', 'refusée : une refonte']]);
    playChain.mockClear();
    const own = mission({ author_agent: 'maxime', state: 'en_attente_maxime' });
    store.load([own]);
    store.applyMission({ ...own, state: 'refusee' });
    expect(playChain).not.toHaveBeenCalled();
  });

  it('truncates what to 60 characters with an ellipsis', () => {
    const { store, playChain } = mk();
    const what = 'a'.repeat(80);
    store.applyMission(mission({ what }));
    expect(playChain).toHaveBeenCalledWith([['adrien', 'maxime', `demande : ${'a'.repeat(60)}…`]]);
  });

  it('event text uses the current name after a rename', () => {
    const { store, pushEvent, names } = mk();
    store.applyEvent(event({ agent_id: 'noah', text: 'écrit les tests' }));
    names.noah = 'Noé';
    store.applyEvent(event({ id: 2, agent_id: 'noah', text: 'ouvre la PR' }));
    expect(pushEvent).toHaveBeenNthCalledWith(1, {
      at: new Date('2026-11-14T10:05:00.000Z'),
      kind: 'work',
      text: '🛠 Noah écrit les tests',
    });
    expect(pushEvent).toHaveBeenNthCalledWith(2, expect.objectContaining({ text: '🛠 Noé ouvre la PR' }));
  });

  it('ignores an event whose agent is unknown', () => {
    const { store, pushEvent } = mk();
    store.applyEvent(event({ agent_id: 'robot' }));
    expect(pushEvent).not.toHaveBeenCalled();
  });

  it('applyMessages is idempotent; thread(agent) keeps one CEO thread in id order and notifies once', () => {
    const { store } = mk();
    const cb = vi.fn();
    store.subscribe(cb);
    const msg = (id: number, agent: string, sender: 'humain' | 'agent' = 'humain') =>
      ({ id, mission_id: 'm', at: '2026-12-02T10:00:00Z', sender, agent_id: agent, text: `t${id}` });
    store.applyMessages([msg(3, 'maxime', 'agent'), msg(1, 'maxime'), msg(2, 'adrien')]);
    expect(cb).toHaveBeenCalledTimes(1);
    expect(store.thread('maxime').map((m) => m.id)).toEqual([1, 3]);
    expect(store.thread('adrien').map((m) => m.id)).toEqual([2]);
    store.applyMessages([msg(1, 'maxime')]);
    expect(cb).toHaveBeenCalledTimes(1);
    store.applyMessages([{ ...msg(9, 'maxime'), sender: 'robot' as 'agent' }]);
    expect(store.thread('maxime').map((m) => m.id)).toEqual([1, 3]);
  });

  it('pendingForMe counts en_attente_maxime only for maxime', () => {
    const rows = [mission({ state: 'en_attente_maxime' }), mission({ state: 'en_attente_maxime' }), mission({ state: 'acceptee' })];
    const a = mk(maxime);
    a.store.load(rows);
    expect(a.store.pendingForMe()).toBe(2);
    const b = mk(adrien);
    b.store.load(rows);
    expect(b.store.pendingForMe()).toBe(0);
  });

  it('list is newest first and capped at 50', () => {
    const { store } = mk();
    const rows = Array.from({ length: 55 }, () => mission());
    store.load(rows);
    const l = store.list();
    expect(l).toHaveLength(50);
    expect(l[0].id).toBe(rows[54].id);
    expect(l[49].id).toBe(rows[5].id);
  });

  it('treats a malformed report as no report', () => {
    const { store } = mk();
    const ok = { summary: 's', files: [], to_verify: [], duration_s: 3 };
    const a = mission({ report: { nope: true } as any });
    const b = mission({ report: ok });
    store.load([a, b]);
    expect(store.get(a.id)?.report).toBeNull();
    expect(store.get(b.id)?.report).toEqual(ok);
  });

  it('notifies subscribers and bumps the version', () => {
    const { store } = mk();
    const cb = vi.fn();
    const off = store.subscribe(cb);
    const v = store.version();
    store.applyMission(mission());
    expect(cb).toHaveBeenCalledTimes(1);
    expect(store.version()).toBe(v + 1);
    off();
    store.applyMission(mission());
    expect(cb).toHaveBeenCalledTimes(1);
  });
});

function fakeClient(rows: MissionRow[] = []) {
  const handlers: { filter: any; cb: (p: any) => void }[] = [];
  let statusCb: (s: string) => void = () => {};
  const channel: any = {
    on: vi.fn((_t: string, filter: any, cb: any) => {
      handlers.push({ filter, cb });
      return channel;
    }),
    subscribe: vi.fn((cb: any) => {
      statusCb = cb;
      return channel;
    }),
  };
  const query = {
    select: vi.fn(() => query),
    order: vi.fn(() => query),
    limit: vi.fn(async () => ({ data: rows, error: null })),
  };
  const client = {
    channel: vi.fn(() => channel),
    removeChannel: vi.fn(),
    from: vi.fn(() => query),
  };
  const fire = (table: string, event: string, row: unknown) =>
    handlers.filter((h) => h.filter.table === table && h.filter.event === event).forEach((h) => h.cb({ new: row }));
  return { client, channel, query, fire, status: (s: string) => statusCb(s) };
}

describe('subscribeMissions', () => {
  it('listens on qg-missions and routes changes to the store', () => {
    const f = fakeClient();
    const store = { applyMission: vi.fn(), applyEvent: vi.fn() } as any;
    subscribeMissions(f.client, store, { doc: null });
    expect(f.client.channel).toHaveBeenCalledWith('qg-missions');
    const m = mission();
    f.fire('missions', 'INSERT', m);
    f.fire('missions', 'UPDATE', m);
    f.fire('mission_events', 'INSERT', event());
    expect(store.applyMission).toHaveBeenCalledTimes(2);
    expect(store.applyEvent).toHaveBeenCalledWith(event());
  });

  it('ignores refused payloads (errors, empty row) with a single warning', () => {
    const f = fakeClient();
    const store = { applyMission: vi.fn(), applyEvent: vi.fn() } as any;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    subscribeMissions(f.client, store, { doc: null });
    const fireRaw = (table: string, event: string, p: any) =>
      f.channel.on.mock.calls
        .filter((c: any[]) => c[1].table === table && c[1].event === event)
        .forEach((c: any[]) => c[2](p));
    const refused = { table: 'missions', type: 'INSERT', record: {}, columns: [], errors: ['Error 401: Unauthorized'], new: {} };
    expect(() => fireRaw('missions', 'INSERT', refused)).not.toThrow();
    fireRaw('missions', 'UPDATE', { new: { state: 'en_cours' } });
    fireRaw('mission_events', 'INSERT', { ...refused, table: 'mission_events' });
    fireRaw('missions', 'INSERT', { new: mission(), errors: ['Error 401: Unauthorized'] });
    expect(store.applyMission).not.toHaveBeenCalled();
    expect(store.applyEvent).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
    fireRaw('missions', 'INSERT', { new: mission(), errors: null });
    expect(store.applyMission).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('does not crash the real store on an empty row', () => {
    const f = fakeClient();
    const store = createMissionsStore({ me: maxime, getName: (id) => id, playChain: vi.fn(), pushEvent: vi.fn() });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    subscribeMissions(f.client, store, { doc: null });
    expect(() => f.fire('missions', 'INSERT', {})).not.toThrow();
    expect(store.list()).toEqual([]);
    warn.mockRestore();
  });

  it('authorizes the realtime socket with the session token before joining', async () => {
    const f = fakeClient();
    const order: string[] = [];
    f.channel.subscribe.mockImplementation(() => {
      order.push('subscribe');
      return f.channel;
    });
    const client: any = {
      ...f.client,
      auth: { getSession: vi.fn(async () => ({ data: { session: { access_token: 'jwt-adrien' } } })) },
      realtime: { setAuth: vi.fn(async (t: string) => void order.push(`setAuth:${t}`)) },
    };
    const store = { applyMission: vi.fn(), applyEvent: vi.fn() } as any;
    subscribeMissions(client, store, { doc: null });
    expect(f.channel.subscribe).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(f.channel.subscribe).toHaveBeenCalled());
    expect(order).toEqual(['setAuth:jwt-adrien', 'subscribe']);
  });

  it('on reconnect, re-reads the last 50 missions through applyMission', async () => {
    const rows = [mission(), mission()];
    const f = fakeClient(rows);
    const store = { applyMission: vi.fn(), applyEvent: vi.fn() } as any;
    subscribeMissions(f.client, store, { doc: null });
    f.status('SUBSCRIBED');
    await Promise.resolve();
    expect(f.client.from).not.toHaveBeenCalled();
    f.status('SUBSCRIBED');
    await vi.waitFor(() => expect(store.applyMission).toHaveBeenCalledTimes(2));
    expect(f.client.from).toHaveBeenCalledWith('missions');
    expect(f.query.select).toHaveBeenCalledWith('*');
    expect(f.query.order).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(f.query.limit).toHaveBeenCalledWith(50);
  });

  it('re-reads when the tab becomes visible and removes the channel on close', async () => {
    const f = fakeClient([mission()]);
    const store = { applyMission: vi.fn(), applyEvent: vi.fn() } as any;
    const listeners: Record<string, () => void> = {};
    const doc = {
      visibilityState: 'visible' as DocumentVisibilityState,
      addEventListener: vi.fn((t: string, cb: () => void) => (listeners[t] = cb)),
      removeEventListener: vi.fn(),
    } as any;
    const off = subscribeMissions(f.client, store, { doc });
    listeners.visibilitychange();
    await vi.waitFor(() => expect(store.applyMission).toHaveBeenCalledTimes(1));
    off();
    expect(f.client.removeChannel).toHaveBeenCalledWith(f.channel);
    expect(doc.removeEventListener).toHaveBeenCalledWith('visibilitychange', listeners.visibilitychange);
  });
});
