export type NameResult = { ok: true; value: string } | { ok: false; error: string };

/**
 * Lettres que la police pixel sait dessiner (src/engine/font.ts : A–Z et les accents de ACC),
 * en majuscules et minuscules. Un prénom commence par une lettre, puis lettres, espaces,
 * tirets et apostrophes (droite ou typographique).
 */
const LETTER = "A-Za-zÀÂÉÈÊËÎÏÔÛÙÇàâéèêëîïôûùç";
const NAME_RE = new RegExp(`^[${LETTER}][${LETTER} '’-]{0,15}$`, "u");

/**
 * Règle unique, partagée par le champ de renommage et l'action serveur :
 * NFC, nettoyage des espaces, 1 à 16 caractères, lettres dessinables, puis unicité
 * (sans tenir compte des majuscules).
 */
export function validateName(name: string, others: string[]): NameResult {
  const value = name.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!value) return { ok: false, error: 'Le prénom ne peut pas être vide.' };
  if ([...value].length > 16) return { ok: false, error: 'Le prénom fait 16 caractères au maximum.' };
  if (!NAME_RE.test(value)) {
    return { ok: false, error: 'Utilise seulement des lettres (accents français compris), espaces, tirets et apostrophes.' };
  }
  const key = value.toLocaleLowerCase('fr');
  if (others.some((o) => o.normalize('NFC').trim().toLocaleLowerCase('fr') === key)) {
    return { ok: false, error: 'Ce prénom est déjà pris.' };
  }
  return { ok: true, value };
}
