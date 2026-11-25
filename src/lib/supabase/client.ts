import { createBrowserClient } from '@supabase/ssr';

type BrowserClient = ReturnType<typeof createBrowserClient>;
let shared: BrowserClient | null = null;

/**
 * Client navigateur unique : une seule session, un seul socket temps réel pour tout l'onglet.
 * (@supabase/ssr met déjà le client en cache dans le navigateur ; on le rend explicite.)
 */
export function createClient(): BrowserClient {
  shared ??= createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  return shared;
}
