export type ActionResult = { ok: true } | { ok: false; error: string; status?: 401 | 403 | 409 };

/** Aide côté client : renvoie `null` si l'action a réussi, sinon le message d'erreur (401 → page de connexion). */
export function handleActionResult(result: ActionResult, push: (href: string) => void): string | null {
  if (result.ok) return null;
  if (result.status === 401) push('/login');
  return result.error;
}
