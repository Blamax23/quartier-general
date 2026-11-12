import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { Office } from '@/ui/Office';
import '@/ui/ui.css';
import { readOffice } from './officeInit';
import { AccountMissing, ReadError } from './OfficeScreens';

export const dynamic = 'force-dynamic';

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

  const load = readOffice(account, overrides, tools);
  if (load.kind === 'error') return <ReadError />;
  if (load.kind === 'missing') return <AccountMissing />;
  return <Office init={load.init} />;
}
