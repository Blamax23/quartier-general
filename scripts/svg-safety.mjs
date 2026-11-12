// Garde-fou des logos : un SVG servi depuis public/ ne doit rien pouvoir exécuter.
// Partagé par scripts/fetch-logos.mjs et tests/data/logos.test.ts.

/** Contenu actif interdit : script, gestionnaire d'événement, URL javascript:, foreignObject. */
export const UNSAFE_SVG = /<script|\son\w+\s*=|javascript:|<foreignObject/i;

/** Lève une erreur (bruyante) si le SVG n'est pas un document <svg>…</svg> inerte. */
export function assertSafeSvg(svg, label) {
  const text = String(svg).trim();
  if (!text.startsWith('<svg') || !text.endsWith('</svg>')) {
    throw new Error(`${label} : SVG invalide (doit commencer par <svg et finir par </svg>)`);
  }
  const hit = UNSAFE_SVG.exec(text);
  if (hit) throw new Error(`${label} : contenu actif refusé dans le SVG (« ${hit[0].trim()} »)`);
}
