/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi } from 'vitest';
import { AGENTS } from '@/data/agents';
import { mergeOverrides, subscribeRealtime } from '@/office/customization';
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
});
