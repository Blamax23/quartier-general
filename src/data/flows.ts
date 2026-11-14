import type { AgentId } from './agents';

/** Passages de dossier entre agents : [émetteur, destinataire, message]. */
export const FLOWS: [AgentId, AgentId, string][] = [
  ['nina', 'romain', 'rushes triés, 38 voitures identifiées'],
  ['romain', 'yanis', '💰 vendue ! montage de la n°27'],
  ['romain', 'lou', '💰 vendue ! montage de la n°112'],
  ['romain', 'marc', 'nouvelle vente à saisir · 45 €'],
  ['yanis', 'chloe', 'best-of prêt pour YouTube'],
  ['lou', 'sarah', '3 passages pour TikTok et Insta'],
  ['adrien', 'romain', 'liste des pilotes à relancer'],
  ['nina', 'adrien', 'un numéro mal lu par l’outil de tri'],
  ['maxime', 'victor', 'nouvelle mission'],
  ['victor', 'lea', 'refonte de la boutique Rallye'],
  ['victor', 'noah', 'mieux lire les numéros de course'],
  ['victor', 'jules', 'prototype de niveau'],
  ['lea', 'ana', 'à tester avant mise en ligne'],
  ['ana', 'hugo', 'bug trouvé au paiement'],
  ['hugo', 'ana', 'corrigé, à retester'],
  ['noah', 'sacha', 'nouveau jeu de données'],
  ['clara', 'ines', 'maquette de la page produit'],
  ['theo', 'mila', 'sprites des personnages'],
  ['zoe', 'victor', 'un nouveau modèle sorti ce matin'],
  ['ilan', 'camille', 'ce que fait la concurrence'],
  ['camille', 'clara', 'visuels du lancement'],
  ['camille', 'chloe', 'teaser commun pour YouTube'],
  ['paul', 'maxime', 'coût des API ce mois-ci'],
  ['jade', 'paul', 'abonnements Stripe du jour'],
  ['malo', 'jules', 'crash au niveau 3'],
  ['sacha', 'ana', 'modèle à valider'],
  ['adrien', 'maxime', 'point sur l’outil de tri'],
];

/**
 * Demandes de fonctionnalité de l'aile vidéo : Adrien passe toujours par Maxime,
 * qui confie la demande au CTO, qui la donne au bon lead : [demande, lead].
 */
export const FEATURE_REQUESTS: [string, AgentId][] = [
  ['une page « mes vidéos » pour les pilotes', 'lea'],
  ['un formulaire de commande plus simple', 'lea'],
  ['lire les numéros de course de nuit', 'noah'],
  ['un export vertical pour TikTok', 'noah'],
  ['un mini-jeu pour la chaîne YouTube', 'jules'],
];
