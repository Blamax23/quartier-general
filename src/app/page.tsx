import { redirect } from 'next/navigation';
import { AGENTS, type AgentId } from '@/data/agents';
import { createClient } from '@/lib/supabase/server';
import type { OverrideRow, ToolRow } from '@/office/customization';
import type { OfficeInit } from '@/office/store';
import { Office } from '@/ui/Office';
import { QgLogo } from '@/ui/QgLogo';
import '@/ui/ui.css';
import { signOut } from './actions';

export const dynamic = 'force-dynamic';

const AGENT_IDS: ReadonlySet<string> = new Set(AGENTS.map((a) => a.id));

function AccountMissing() {
  return (
    <main className="qg-missing">
      <div className="hq-card">
        <QgLogo size={48} />
        <p>Ce compte n’est rattaché à aucun agent du QG. Demande à Maxime de créer ta ligne dans « accounts ».</p>
        <form action={signOut}>
          <button type="submit" className="cbtn">
            Se déconnecter
          </button>
        </form>
      </div>
    </main>
  );
}

export default async function Home() {
  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  // le proxy redirige déjà ; défense en profondeur
  if (!auth.user) redirect('/login');

  const [account, overrides, tools] = await Promise.all([
    db.from('accounts').select('first_name, wing, agent_id').eq('user_id', auth.user.id).maybeSingle(),
    db.from('agent_overrides').select('agent_id, wing, name, look'),
    db.from('tool_connections').select('tool_id, connected'),
  ]);

  const a = account.data;
  if (!a || !AGENT_IDS.has(a.agent_id) || (a.wing !== 'video' && a.wing !== 'dev')) return <AccountMissing />;

  const init: OfficeInit = {
    me: { agentId: a.agent_id as AgentId, wing: a.wing, firstName: a.first_name },
    overrides: (overrides.data ?? []) as OverrideRow[],
    tools: (tools.data ?? []) as ToolRow[],
  };
  return <Office init={init} />;
}
