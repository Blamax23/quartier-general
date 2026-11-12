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

interface RealtimeChannel {
  on(type: 'postgres_changes', filter: Record<string, unknown>, cb: (payload: { new: Record<string, unknown> }) => void): RealtimeChannel;
  subscribe(): unknown;
}
export interface RealtimeClient {
  channel(name: string): RealtimeChannel;
  removeChannel(channel: RealtimeChannel): unknown;
}

export function subscribeRealtime(client: RealtimeClient, onChange: (c: RowChange) => void): () => void {
  const channel = client.channel('qg-customizations');
  const toOverride = (n: Record<string, unknown>): OverrideRow => ({
    agent_id: String(n.agent_id),
    wing: n.wing as 'video' | 'dev',
    name: (n.name as string | null) ?? null,
    look: n.look ?? null,
  });
  const toTool = (n: Record<string, unknown>): ToolRow => ({ tool_id: String(n.tool_id), connected: Boolean(n.connected) });
  for (const event of ['INSERT', 'UPDATE']) {
    channel.on('postgres_changes', { event, schema: 'public', table: 'agent_overrides' }, (p) => {
      if (p.new) onChange({ table: 'agent_overrides', row: toOverride(p.new) });
    });
    channel.on('postgres_changes', { event, schema: 'public', table: 'tool_connections' }, (p) => {
      if (p.new) onChange({ table: 'tool_connections', row: toTool(p.new) });
    });
  }
  channel.subscribe();
  return () => {
    client.removeChannel(channel);
  };
}

