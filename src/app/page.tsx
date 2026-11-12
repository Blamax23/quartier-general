import { createClient } from '@/lib/supabase/server';
import { signOut } from './actions';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  const { data: account } = auth.user
    ? await db.from('accounts').select('first_name').eq('user_id', auth.user.id).maybeSingle()
    : { data: null };

  return (
    <main>
      <p>Quartier Général — en construction</p>
      <p>Connecté : {account?.first_name ?? 'inconnu'}</p>
      <form action={signOut}>
        <button type="submit">Se déconnecter</button>
      </form>
    </main>
  );
}
