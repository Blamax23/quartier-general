import { AGENTS, type AgentId, type Look } from '@/data/agents';
import { TOOLS, type ToolId } from '@/data/tools';
import type { OfficeEvent } from '@/sim/types';
import { mergeLook, mergeOverrides, type OverrideRow, type RowChange, type ToolRow } from './customization';

export interface OfficeMe {
  agentId: AgentId;
  wing: 'video' | 'dev';
  firstName: string;
}

export interface OfficeInit {
  me: OfficeMe;
  overrides: OverrideRow[];
  tools: ToolRow[];
}

/** Événement rangé par le store : `id` croissant, clé React stable même pour deux événements identiques. */
export type LoggedEvent = OfficeEvent & { readonly id: number };

export interface OfficeStore {
  me: OfficeMe;
  connected: Set<ToolId>;
  getName(id: AgentId): string;
  getLook(id: AgentId): Look;
  journal(): LoggedEvent[];
  feed(): LoggedEvent[];
  pushEvent(e: OfficeEvent): void;
  apply(change: RowChange): void;
  setNameLocal(id: AgentId, name: string): () => void;
  setLookLocal(id: AgentId, look: Look): () => void;
  setConnectedLocal(toolId: ToolId, connected: boolean): () => void;
  subscribe(cb: () => void): () => void;
  version(): number;
}

const JOURNAL_MAX = 40;
const FEED_SIZE = 3;
const TOOL_IDS: ReadonlySet<string> = new Set(TOOLS.map((t) => t.id));
const AGENT_IDS: ReadonlySet<string> = new Set(AGENTS.map((a) => a.id));

export function createOfficeStore(init: OfficeInit): OfficeStore {
  const { names, looks } = mergeOverrides(AGENTS, init.overrides);
  const connected = new Set<ToolId>();
  for (const t of init.tools) if (t.connected && TOOL_IDS.has(t.tool_id)) connected.add(t.tool_id as ToolId);

  let work: LoggedEvent[] = []; // plus récent d'abord
  let recent: LoggedEvent[] = []; // plus ancien d'abord
  let nextId = 1;
  let ver = 0;
  const subs = new Set<() => void>();
  const notify = () => {
    ver++;
    for (const cb of [...subs]) cb();
  };

  return {
    me: init.me,
    connected,
    getName: (id) => names[id],
    getLook: (id) => looks[id],
    journal: () => work,
    feed: () => recent,
    pushEvent(ev) {
      const e: LoggedEvent = { ...ev, id: nextId++ };
      if (e.kind === 'work') work = [e, ...work].slice(0, JOURNAL_MAX);
      recent = [...recent, e].slice(-FEED_SIZE);
      notify();
    },
    apply(change) {
      if (change.table === 'agent_overrides') {
        const r = change.row;
        if (!AGENT_IDS.has(r.agent_id)) return;
        const id = r.agent_id as AgentId;
        const def = AGENTS.find((a) => a.id === id)!;
        names[id] = r.name || def.defaultName;
        looks[id] = mergeLook(def.look, r.look);
      } else {
        const r = change.row;
        if (!TOOL_IDS.has(r.tool_id)) return;
        if (r.connected) connected.add(r.tool_id as ToolId);
        else connected.delete(r.tool_id as ToolId);
      }
      notify();
    },
    setNameLocal(id, name) {
      const prev = names[id];
      names[id] = name;
      notify();
      return () => {
        if (names[id] !== name) return;
        names[id] = prev;
        notify();
      };
    },
    setLookLocal(id, look) {
      const prev = looks[id];
      looks[id] = look;
      notify();
      return () => {
        if (looks[id] !== look) return;
        looks[id] = prev;
        notify();
      };
    },
    setConnectedLocal(toolId, value) {
      const prev = connected.has(toolId);
      const set = (v: boolean) => {
        if (v) connected.add(toolId);
        else connected.delete(toolId);
        notify();
      };
      set(value);
      return () => {
        if (connected.has(toolId) !== value) return;
        set(prev);
      };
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
