'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

const BAD_CREDENTIALS = 'Identifiants incorrects';
const UNREACHABLE = 'Connexion au serveur impossible, réessaie.';
const RATE_LIMITED = 'Trop de tentatives, attends une minute avant de réessayer.';

/**
 * Message d'erreur de connexion : trop de tentatives (429), identifiants refusés (autre 4xx),
 * sinon serveur injoignable ou en panne (réseau, 5xx, erreur levée).
 */
export function loginErrorMessage(err: { status?: number; code?: string; name?: string } | null | undefined): string {
  const status = typeof err?.status === 'number' ? err.status : 0;
  if (status === 429 || (err?.code ?? '').startsWith('over_')) return RATE_LIMITED;
  if (err?.name === 'AuthRetryableFetchError') return UNREACHABLE;
  if (status >= 400 && status < 500) return BAD_CREDENTIALS;
  return UNREACHABLE;
}

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    let navigating = false;
    try {
      const { error: err } = await createClient().auth.signInWithPassword({
        email: String(form.get('email') ?? '').trim(),
        password: String(form.get('password') ?? ''),
      });
      if (err) setError(loginErrorMessage(err));
      else {
        router.replace('/');
        router.refresh();
        navigating = true;
      }
    } catch (err) {
      setError(loginErrorMessage(err as { status?: number }));
    } finally {
      // le bouton n'est jamais laissé désactivé, sauf pendant la redirection après succès
      if (!navigating) setBusy(false);
    }
  }

  return (
    <form className="login-form" onSubmit={onSubmit}>
      <label>
        E-mail
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        Mot de passe
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {error && <p className="login-error" role="alert">{error}</p>}
      <button type="submit" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
    </form>
  );
}
