export type NameResult = { ok: true; value: string } | { ok: false; error: string };

const NAME_RE = /^[\p{L}][\p{L} '’-]{0,15}$/u;

/** Nettoie les espaces, vérifie la forme puis l'unicité (sans tenir compte des majuscules). */
export function validateName(name: string, others: string[]): NameResult {
  const value = name.trim().replace(/\s+/g, ' ');
  if (!value) return { ok: false, error: 'Le prénom ne peut pas être vide.' };
  if ([...value].length > 16) return { ok: false, error: 'Le prénom fait 16 caractères au maximum.' };
  if (!NAME_RE.test(value)) {
    return { ok: false, error: 'Utilise seulement des lettres, espaces, tirets et apostrophes.' };
  }
  const key = value.toLocaleLowerCase('fr');
  if (others.some((o) => o.trim().toLocaleLowerCase('fr') === key)) {
    return { ok: false, error: 'Ce prénom est déjà pris.' };
  }
  return { ok: true, value };
}
