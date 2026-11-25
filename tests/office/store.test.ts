/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi } from 'vitest';
import { AGENTS } from '@/data/agents';
import { mergeOverrides, readCustomizations, subscribeRealtime } from '@/office/customization';
import { createOfficeStore } from '@/office/store';
import type { OfficeEvent } from '@/sim/types';

const me = { agentId: 'maxime' as const, wing: 'dev' as const, firstName: 'Maxime' };
const def = (id: string) => AGENTS.find((a) => a.id === id)!;
const ev = (kind: 'work' | 'life', n: number): OfficeEvent => ({ at: new Date(n), kind, text: `e${n}` });

describe('mergeOverrides', () => {
  it('garde le prénom par défaut quand name est null', () => {
    const r = mergeOverrides(AGENTS, [{ agent_id: 'lucas', wing: 'video', name: null, look: null }]);
    expect(r.names.lucas).toBe(def('lucas').defaultName);
  });
  it('applique un prénom stocké', () => {
    const r = mergeOverrides(AGENTS, [{ agent_id: 'lucas', wing: 'video', name: 'Luc', look: null }]);
    expect(r.names.lucas).toBe('Luc');
  });
  it('fusionne un look partiel champ par champ', () => {
    const r = mergeOverrides(AGENTS, [
      { agent_id: 'lucas', wing: 'video', name: null, look: { shirt: '#123456', extras: { glasses: true } } },
    ]);
    expect(r.looks.lucas.shirt).toBe('#123456');
    expect(r.looks.lucas.hair).toBe(def('lucas').look.hair);
    expect(r.looks.lucas.pants).toBe(def('lucas').look.pants);
    expect(r.looks.lucas.extras.glasses).toBe(true);
  });
  it('ignore un look mal formé et les agents inconnus', () => {
    const r = mergeOverrides(AGENTS, [
      { agent_id: 'lucas', wing: 'video', name: 'Luc', look: { shirt: 'rouge' } },
      { agent_id: 'zzz', wing: 'dev', name: 'X', look: null },
    ]);
    expect(r.looks.lucas).toEqual(def('lucas').look);
    expect(Object.keys(r.names)).toHaveLength(AGENTS.length);
  });
});

describe('createOfficeStore', () => {
  const mk = () => createOfficeStore({ me, overrides: [], tools: [{ tool_id: 'github', connected: true }, { tool_id: 'nope', connected: true }] });

  it('expose les valeurs initiales', () => {
    const s = mk();
    expect(s.me).toEqual(me);
    expect(s.getName('lucas')).toBe(def('lucas').defaultName);
    expect([...s.connected]).toEqual(['github']);
  });
  it('journal ignore life et coupe à 40, plus récent d’abord', () => {
    const s = mk();
    for (let i = 0; i < 50; i++) s.pushEvent(ev('work', i));
    s.pushEvent(ev('life', 99));
    const j = s.journal();
    expect(j).toHaveLength(40);
    expect(j.every((e) => e.kind === 'work')).toBe(true);
    expect(j[0].text).toBe('e49');
  });
  it('feed = 3 derniers tous types, plus ancien d’abord', () => {
    const s = mk();
    [ev('work', 1), ev('life', 2), ev('work', 3), ev('life', 4)].forEach((e) => s.pushEvent(e));
    expect(s.feed().map((e) => e.text)).toEqual(['e2', 'e3', 'e4']);
  });
  it('chaque événement reçoit un id croissant, même identique dans la même milliseconde', () => {
    const s = mk();
    const same = (): OfficeEvent => ({ at: new Date(5), kind: 'work', text: 'pareil' });
    s.pushEvent(same());
    s.pushEvent(same());
    s.pushEvent(same());
    const ids = s.feed().map((e) => e.id);
    expect(new Set(ids).size).toBe(3);
    expect([...ids].sort((a, b) => a - b)).toEqual(ids);
    expect(new Set(s.journal().map((e) => e.id)).size).toBe(3);
  });
  it('apply d’un prénom notifie les abonnés et met la version à jour', () => {
    const s = mk();
    const cb = vi.fn();
    const off = s.subscribe(cb);
    const v = s.version();
    s.apply({ table: 'agent_overrides', row: { agent_id: 'lucas', wing: 'video', name: 'Luc', look: null } });
    expect(cb).toHaveBeenCalledTimes(1);
    expect(s.getName('lucas')).toBe('Luc');
    expect(s.version()).toBe(v + 1);
    off();
    s.apply({ table: 'tool_connections', row: { tool_id: 'github', connected: false } });
    expect(cb).toHaveBeenCalledTimes(1);
    expect(s.connected.has('github')).toBe(false);
  });
  it('les mises à jour locales sont annulables', () => {
    const s = mk();
    const undo = s.setNameLocal('lucas', 'Luc');
    expect(s.getName('lucas')).toBe('Luc');
    undo();
    expect(s.getName('lucas')).toBe(def('lucas').defaultName);
    const undoT = s.setConnectedLocal('stripe', true);
    expect(s.connected.has('stripe')).toBe(true);
    undoT();
    expect(s.connected.has('stripe')).toBe(false);
    const look = { ...def('lucas').look, shirt: '#010203' };
    const undoL = s.setLookLocal('lucas', look);
    expect(s.getLook('lucas').shirt).toBe('#010203');
    undoL();
    expect(s.getLook('lucas')).toEqual(def('lucas').look);
  });
});

describe('createOfficeStore : annulation et robustesse', () => {
  const mk = () => createOfficeStore({ me, overrides: [], tools: [] });

  it('undo du prénom ne écrase pas un changement temps réel plus récent', () => {
    const s = mk();
    const undo = s.setNameLocal('lucas', 'Luc');
    s.apply({ table: 'agent_overrides', row: { agent_id: 'lucas', wing: 'video', name: 'Lucas B', look: null } });
    const cb = vi.fn();
    s.subscribe(cb);
    undo();
    expect(s.getName('lucas')).toBe('Lucas B');
    expect(cb).not.toHaveBeenCalled();
  });
  it('undo de l’outil ne écrase pas un changement temps réel plus récent', () => {
    const s = mk();
    const undo = s.setConnectedLocal('stripe', true);
    s.apply({ table: 'tool_connections', row: { tool_id: 'stripe', connected: false } });
    s.apply({ table: 'tool_connections', row: { tool_id: 'stripe', connected: true } });
    s.apply({ table: 'tool_connections', row: { tool_id: 'stripe', connected: false } });
    undo();
    expect(s.connected.has('stripe')).toBe(false);
    const undo2 = s.setConnectedLocal('github', true);
    s.apply({ table: 'tool_connections', row: { tool_id: 'github', connected: false } });
    undo2();
    expect(s.connected.has('github')).toBe(false);
  });
  it('undo du look ne écrase pas un changement temps réel plus récent', () => {
    const s = mk();
    const undo = s.setLookLocal('lucas', { ...def('lucas').look, shirt: '#010203' });
    s.apply({ table: 'agent_overrides', row: { agent_id: 'lucas', wing: 'video', name: null, look: { shirt: '#0a0b0c' } } });
    undo();
    expect(s.getLook('lucas').shirt).toBe('#0a0b0c');
  });
  it('apply ignore agent et outil inconnus sans notifier', () => {
    const s = mk();
    const cb = vi.fn();
    s.subscribe(cb);
    expect(() => {
      s.apply({ table: 'agent_overrides', row: { agent_id: 'zzz', wing: 'dev', name: 'X', look: null } });
      s.apply({ table: 'tool_connections', row: { tool_id: 'nope', connected: true } });
    }).not.toThrow();
    expect(cb).not.toHaveBeenCalled();
    expect(s.connected.size).toBe(0);
  });
  it('apply avec look mal formé ou name vide garde les défauts', () => {
    const s = mk();
    s.apply({ table: 'agent_overrides', row: { agent_id: 'lucas', wing: 'video', name: 'Luc', look: null } });
    const cb = vi.fn();
    s.subscribe(cb);
    s.apply({ table: 'agent_overrides', row: { agent_id: 'lucas', wing: 'video', name: '', look: { shirt: 'rouge' } } });
    expect(s.getName('lucas')).toBe(def('lucas').defaultName);
    expect(s.getLook('lucas')).toEqual(def('lucas').look);
    expect(cb).toHaveBeenCalledTimes(1);
  });
});

describe('subscribeRealtime', () => {
  it('s’abonne aux deux tables, mappe les changements et nettoie', () => {
    const handlers: { filter: any; cb: (p: any) => void }[] = [];
    const channel: any = {
      on: vi.fn((_t: string, filter: any, cb: any) => { handlers.push({ filter, cb }); return channel; }),
      subscribe: vi.fn(() => channel),
    };
    const client: any = { channel: vi.fn(() => channel), removeChannel: vi.fn() };
    const onChange = vi.fn();
    const off = subscribeRealtime(client, onChange);
    expect(client.channel).toHaveBeenCalledTimes(1);
    expect(channel.subscribe).toHaveBeenCalled();
    const tables = handlers.map((h) => h.filter.table).sort();
    expect(tables).toContain('agent_overrides');
    expect(tables).toContain('tool_connections');
    const row = { tool_id: 'github', connected: true, updated_by: 'u' };
    handlers.filter((h) => h.filter.table === 'tool_connections').forEach((h) => h.cb({ new: row }));
    expect(onChange).toHaveBeenCalledWith({ table: 'tool_connections', row: { tool_id: 'github', connected: true } });
    off();
    expect(client.removeChannel).toHaveBeenCalledWith(channel);
  });

  it('ignore les changements refusés par le serveur (errors, ligne vide) avec un seul avertissement', () => {
    const handlers: { filter: any; cb: (p: any) => void }[] = [];
    const channel: any = {
      on: vi.fn((_t: string, filter: any, cb: any) => { handlers.push({ filter, cb }); return channel; }),
      subscribe: vi.fn(() => channel),
    };
    const client: any = { channel: vi.fn(() => channel), removeChannel: vi.fn() };
    const onChange = vi.fn();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const off = subscribeRealtime(client, onChange);
    const fire = (table: string, p: any) => handlers.filter((h) => h.filter.table === table).forEach((h) => h.cb(p));
    const refused = { new: {}, columns: [], errors: ['Error 401: Unauthorized'] };
    fire('agent_overrides', refused);
    fire('tool_connections', refused);
    fire('agent_overrides', { new: { wing: 'video' } });
    fire('tool_connections', { new: { tool_id: 'github', connected: true }, errors: ['Error 401: Unauthorized'] });
    expect(onChange).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
    fire('agent_overrides', { new: { agent_id: 'lucas', wing: 'video', name: 'Lucien', look: null }, errors: null });
    expect(onChange).toHaveBeenCalledTimes(2); // INSERT + UPDATE
    warn.mockRestore();
    off();
  });

  it('transmet le jeton de la session au socket avant de rejoindre le canal', async () => {
    const order: string[] = [];
    const channel: any = {
      on: vi.fn(() => channel),
      subscribe: vi.fn(() => { order.push('subscribe'); return channel; }),
    };
    const client: any = {
      channel: vi.fn(() => channel),
      removeChannel: vi.fn(),
      auth: { getSession: vi.fn(async () => ({ data: { session: { access_token: 'jwt-maxime' } } })) },
      realtime: { setAuth: vi.fn(async (t: string) => { order.push(`setAuth:${t}`); }) },
    };
    const off = subscribeRealtime(client, vi.fn());
    expect(channel.subscribe).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(channel.subscribe).toHaveBeenCalled());
    expect(order).toEqual(['setAuth:jwt-maxime', 'subscribe']);
    off();
  });

  it('ne rejoint pas un canal fermé pendant la lecture de la session', async () => {
    let release!: () => void;
    const channel: any = { on: vi.fn(() => channel), subscribe: vi.fn(() => channel) };
    const client: any = {
      channel: vi.fn(() => channel),
      removeChannel: vi.fn(),
      auth: { getSession: vi.fn(() => new Promise((r) => { release = () => r({ data: { session: null } }); })) },
      realtime: { setAuth: vi.fn() },
    };
    const off = subscribeRealtime(client, vi.fn());
    off();
    release();
    await new Promise((r) => setTimeout(r, 0));
    expect(channel.subscribe).not.toHaveBeenCalled();
    expect(client.realtime.setAuth).not.toHaveBeenCalled();
  });

  function fakeChannel() {
    const handlers: { filter: any; cb: (p: any) => void }[] = [];
    let status: ((s: string) => void) | null = null;
    const channel: any = {
      on: vi.fn((_t: string, filter: any, cb: any) => { handlers.push({ filter, cb }); return channel; }),
      subscribe: vi.fn((cb?: (s: string) => void) => { status = cb ?? null; return channel; }),
    };
    const client: any = { channel: vi.fn(() => channel), removeChannel: vi.fn() };
    const emit = (table: string, row: any) =>
      handlers.filter((h) => h.filter.table === table && h.filter.event === 'UPDATE').forEach((h) => h.cb({ new: row }));
    return { client, channel, emit, status: (s: string) => status?.(s) };
  }
  function fakeDoc() {
    const listeners = new Set<() => void>();
    const doc = {
      visibilityState: 'visible' as DocumentVisibilityState,
      addEventListener: vi.fn((_t: string, cb: () => void) => listeners.add(cb)),
      removeEventListener: vi.fn((_t: string, cb: () => void) => listeners.delete(cb)),
    };
    const fire = (v: DocumentVisibilityState) => {
      doc.visibilityState = v;
      for (const l of [...listeners]) l();
    };
    return { doc, fire, listeners };
  }
  const rows = {
    overrides: [{ agent_id: 'lucas', wing: 'video' as const, name: 'Lucien', look: null }],
    tools: [{ tool_id: 'github', connected: false }],
  };
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('relit les deux tables après une reconnexion (SUBSCRIBED suivant), pas au premier abonnement', async () => {
    const f = fakeChannel();
    const d = fakeDoc();
    const resync = vi.fn(async () => rows);
    const onChange = vi.fn();
    const off = subscribeRealtime(f.client, onChange, { resync, doc: d.doc });
    f.status('SUBSCRIBED');
    await flush();
    expect(resync).not.toHaveBeenCalled();
    f.status('CHANNEL_ERROR');
    f.status('SUBSCRIBED');
    await flush();
    expect(resync).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ table: 'agent_overrides', row: rows.overrides[0] });
    expect(onChange).toHaveBeenCalledWith({ table: 'tool_connections', row: rows.tools[0] });
    off();
  });

  it('relit quand l’onglet redevient visible, et plus du tout après nettoyage', async () => {
    const f = fakeChannel();
    const d = fakeDoc();
    const resync = vi.fn(async () => rows);
    const onChange = vi.fn();
    const off = subscribeRealtime(f.client, onChange, { resync, doc: d.doc });
    d.fire('hidden');
    await flush();
    expect(resync).not.toHaveBeenCalled();
    d.fire('visible');
    await flush();
    expect(resync).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledTimes(2);
    off();
    expect(d.listeners.size).toBe(0);
    d.fire('visible');
    f.status('SUBSCRIBED');
    f.status('SUBSCRIBED');
    await flush();
    expect(resync).toHaveBeenCalledTimes(1);
  });

  it('une relecture qui croise un changement temps réel est refaite (jamais de valeur périmée)', async () => {
    const f = fakeChannel();
    const d = fakeDoc();
    let n = 0;
    const resync = vi.fn(async () => {
      n++;
      // la première lecture voit l'ancien état, et un changement arrive pendant qu'elle court
      if (n === 1) {
        f.emit('agent_overrides', { agent_id: 'lucas', wing: 'video', name: 'Neuf', look: null });
        return { overrides: [{ agent_id: 'lucas', wing: 'video' as const, name: 'Vieux', look: null }], tools: [] };
      }
      return { overrides: [{ agent_id: 'lucas', wing: 'video' as const, name: 'Neuf', look: null }], tools: [] };
    });
    const names: (string | null)[] = [];
    subscribeRealtime(f.client, (c) => { if (c.table === 'agent_overrides') names.push(c.row.name); }, { resync, doc: d.doc });
    d.fire('visible');
    await flush();
    await flush();
    expect(resync).toHaveBeenCalledTimes(2);
    expect(names).toEqual(['Neuf', 'Neuf']);
  });

  it('une relecture en échec est ignorée sans casser l’abonnement', async () => {
    const f = fakeChannel();
    const d = fakeDoc();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const resync = vi.fn(async () => { throw new Error('réseau'); });
      const onChange = vi.fn();
      subscribeRealtime(f.client, onChange, { resync, doc: d.doc });
      d.fire('visible');
      await flush();
      expect(onChange).not.toHaveBeenCalled();
      f.emit('tool_connections', { tool_id: 'github', connected: true });
      expect(onChange).toHaveBeenCalledTimes(1);
    } finally {
      warn.mockRestore();
    }
  });
});

describe('readCustomizations', () => {
  it('lit agent_overrides et tool_connections avec un faux client', async () => {
    const from = vi.fn((t: string) => ({
      select: vi.fn(async () => ({
        data: t === 'agent_overrides' ? [{ agent_id: 'lucas', wing: 'video', name: 'Luc', look: { shirt: '#123456' } }] : [{ tool_id: 'github', connected: 1 }],
        error: null,
      })),
    }));
    const r = await readCustomizations({ from } as any);
    expect(from).toHaveBeenCalledWith('agent_overrides');
    expect(from).toHaveBeenCalledWith('tool_connections');
    expect(r.overrides).toEqual([{ agent_id: 'lucas', wing: 'video', name: 'Luc', look: { shirt: '#123456' } }]);
    expect(r.tools).toEqual([{ tool_id: 'github', connected: true }]);
  });
  it('rejette si une des lectures échoue', async () => {
    const from = vi.fn((t: string) => ({
      select: vi.fn(async () => (t === 'tool_connections' ? { data: null, error: { message: 'boom' } } : { data: [], error: null })),
    }));
    await expect(readCustomizations({ from } as any)).rejects.toThrow();
  });
});
