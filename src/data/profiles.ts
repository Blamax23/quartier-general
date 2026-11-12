import type { AgentId } from './agents';
import type { ToolId } from './tools';

export interface Profile {
  title: string;
  job: string;
  skills: string[];
  tools: ToolId[];
  boss: AgentId | null;
  /** Responsables directs uniquement. */
  team: AgentId[];
}

export const PROFILES: Record<AgentId, Profile> = {
  adrien: { title: 'CEO de la partie vidéo', job: 'Dirige la partie vidéo : calendrier des rallyes, répartition des vidéastes, relation avec les pilotes et validation finale des montages.', skills: ['Direction d’équipe', 'Réalisation', 'Négociation', 'Ligne éditoriale'], tools: ['google-agenda', 'whatsapp', 'google-drive', 'adrille-rallye', 'instagram'], boss: null, team: ['lucas', 'nina', 'romain', 'marc', 'yanis', 'chloe'] },
  lucas: { title: 'Chef vidéaste terrain', job: 'Repère les spéciales, place l’équipe aux meilleurs points de vue et filme les passages.', skills: ['Tournage', 'Repérage', 'Sécurité en spéciale', 'Coordination terrain'], tools: ['google-maps', 'google-sheets', 'whatsapp', 'google-drive'], boss: 'adrien', team: ['tom', 'enzo'] },
  tom: { title: 'Vidéaste terrain', job: 'Filme les passages en épingle et au ralenti, et rapporte les cartes SD à chaque retour.', skills: ['Cadrage', 'Ralenti', 'Gestion des rushes'], tools: ['google-drive', 'whatsapp'], boss: 'lucas', team: [] },
  enzo: { title: 'Vidéaste & pilote de drone', job: 'Prises de vue aériennes et plans d’ambiance du parc d’assistance.', skills: ['Drone', 'Plans d’ambiance', 'Lecture météo'], tools: ['google-maps', 'google-drive'], boss: 'lucas', team: [] },
  nina: { title: 'Dérush & tri des vidéos', job: 'Récupère toutes les cartes, lance le tri automatique par numéro de course et contrôle les cas douteux.', skills: ['Dérushage', 'Contrôle qualité', 'Classement'], tools: ['adrille-rallye', 'google-drive', 'frame-io'], boss: 'adrien', team: [] },
  romain: { title: 'Ventes aux pilotes', job: 'Contacte chaque pilote après le rallye, envoie les aperçus et encaisse les ventes.', skills: ['Prospection', 'Relance', 'Négociation'], tools: ['gmail', 'whatsapp', 'stripe', 'google-sheets', 'adrille-rallye'], boss: 'adrien', team: [] },
  marc: { title: 'Comptable vidéo', job: 'Suit chaque vente, les factures, les frais de déplacement et la TVA.', skills: ['Facturation', 'Rapprochement bancaire', 'Notes de frais'], tools: ['stripe', 'qonto', 'pennylane', 'google-sheets'], boss: 'adrien', team: [] },
  yanis: { title: 'Chef monteur', job: 'Monte les vidéos vendues et le best-of de chaque rallye.', skills: ['Montage', 'Étalonnage', 'Sound design'], tools: ['davinci-resolve', 'premiere-pro', 'frame-io', 'google-drive'], boss: 'adrien', team: ['lou'] },
  lou: { title: 'Monteuse', job: 'Monte les clips vendus et prépare les formats courts pour les réseaux.', skills: ['Montage rapide', 'Formats verticaux', 'Sous-titres'], tools: ['premiere-pro', 'google-drive'], boss: 'yanis', team: [] },
  chloe: { title: 'Responsable réseaux & YouTube', job: 'Publie le best-of sur YouTube, gère la chaîne, les miniatures et le planning éditorial.', skills: ['YouTube', 'Miniatures', 'SEO vidéo', 'Planning éditorial'], tools: ['youtube-studio', 'canva', 'meta-business-suite'], boss: 'adrien', team: ['sarah'] },
  sarah: { title: 'Réseaux courts', job: 'Publie les passages sur Instagram et TikTok et répond aux commentaires.', skills: ['Reels & TikTok', 'Tendances', 'Community management'], tools: ['instagram', 'tiktok', 'meta-business-suite'], boss: 'chloe', team: [] },
  maxime: { title: 'CEO', job: 'Fixe le cap, arbitre les priorités et confie les missions au CTO, à la CMO et à la Finance.', skills: ['Vision produit', 'Arbitrage', 'Développement'], tools: ['claude', 'github', 'notion', 'gmail', 'google-agenda'], boss: null, team: ['victor', 'camille', 'paul'] },
  victor: { title: 'CTO', job: 'Découpe les missions techniques, les répartit entre Studio Web, Labo IA, Atelier Jeux et Tests, et garde l’architecture propre.', skills: ['Architecture', 'Revue de code', 'Planification', 'Sécurité'], tools: ['github', 'claude-code', 'linear', 'vercel', 'sentry'], boss: 'maxime', team: ['lea', 'noah', 'jules', 'ana'] },
  camille: { title: 'CMO', job: 'Lancements, pages produits, communication de l’entreprise et lien avec l’équipe d’Adrien.', skills: ['Marketing produit', 'Copywriting', 'Lancements', 'Analytics'], tools: ['google-analytics', 'canva', 'notion', 'linkedin', 'instagram'], boss: 'maxime', team: ['clara', 'zoe'] },
  lea: { title: 'Lead Studio Web', job: 'Sites et boutiques : Adrille Rallye, WosSneakers, DLP Companion, Portfolio.', skills: ['Next.js', 'React', 'Supabase', 'Paiements'], tools: ['github', 'vercel', 'supabase', 'stripe'], boss: 'victor', team: ['hugo', 'ines'] },
  hugo: { title: 'Développeur back-end', job: 'API, paiements, livraisons et bases de données des boutiques.', skills: ['Node.js', 'PostgreSQL', 'Stripe', 'Medusa'], tools: ['github', 'supabase', 'stripe', 'sendcloud'], boss: 'lea', team: [] },
  ines: { title: 'Développeuse front-end', job: 'Intègre les maquettes, soigne les animations et le responsive.', skills: ['React', 'Tailwind', 'Accessibilité', 'Animations'], tools: ['github', 'figma', 'vercel'], boss: 'lea', team: [] },
  noah: { title: 'Lead Labo IA', job: 'Bots et modèles : AgentBTP, AgentSki, lecture des numéros de course du Rallye.', skills: ['LLM & agents', 'Vision (YOLO, OCR)', 'Évaluation', 'Prompting'], tools: ['claude', 'openrouter', 'hugging-face', 'telegram'], boss: 'victor', team: ['sacha'] },
  sacha: { title: 'Ingénieur données', job: 'Prépare les jeux de données, entraîne et mesure les modèles (projet LLM, Cartoonize).', skills: ['Python', 'PyTorch', 'Fine-tuning', 'Datasets'], tools: ['hugging-face', 'jupyter', 'github'], boss: 'noah', team: [] },
  jules: { title: 'Lead Atelier Jeux', job: 'Échappée, Pax Historia et les jeux narratifs : gameplay, simulation, équilibrage.', skills: ['Godot', 'Game design', 'Simulation'], tools: ['godot', 'github', 'itch-io'], boss: 'victor', team: ['mila'] },
  mila: { title: 'Dev jeux & narration', job: 'Niveaux, dialogues et visual novels (Lincea, Carroz).', skills: ['Visual novels', 'Narration', 'Level design'], tools: ['godot'], boss: 'jules', team: [] },
  clara: { title: 'Lead Design', job: 'Identité visuelle, interfaces et maquettes de tous les produits.', skills: ['UI/UX', 'Identité visuelle', 'Prototypage'], tools: ['figma', 'canva', 'notion'], boss: 'camille', team: ['theo'] },
  theo: { title: 'Designer illustrateur', job: 'Pixel art, logos, sprites de jeux et visuels pour les réseaux.', skills: ['Pixel art', 'Illustration', 'Logos'], tools: ['figma', 'photoshop'], boss: 'clara', team: [] },
  ana: { title: 'Lead Tests & qualité', job: 'Recette avant chaque mise en ligne et tests automatiques.', skills: ['Tests de bout en bout', 'Recette', 'Rapports de bugs'], tools: ['playwright', 'github', 'sentry'], boss: 'victor', team: ['malo'] },
  malo: { title: 'Testeur', job: 'Chasse aux bugs sur les sites, les jeux et les apps mobiles.', skills: ['Tests exploratoires', 'Reproduction de bugs', 'Mobile'], tools: ['playwright', 'testflight', 'linear'], boss: 'ana', team: [] },
  zoe: { title: 'Lead Veille', job: 'Repère les nouveaux modèles, les nouvelles libs et les tendances utiles à l’entreprise.', skills: ['Recherche', 'Synthèse', 'Benchmark'], tools: ['perplexity', 'feedly', 'x', 'notion'], boss: 'camille', team: ['ilan'] },
  ilan: { title: 'Veille concurrence', job: 'Surveille les concurrents d’Adrille Rallye et les prix du marché.', skills: ['Analyse concurrentielle', 'Pricing', 'Synthèse'], tools: ['perplexity', 'notion'], boss: 'zoe', team: [] },
  paul: { title: 'Lead Finance', job: 'Budget, coût des API, abonnements et prévisions.', skills: ['Budget', 'Prévisionnel', 'Suivi des coûts'], tools: ['stripe', 'qonto', 'google-sheets', 'claude-console'], boss: 'maxime', team: ['jade'] },
  jade: { title: 'Finance opérationnelle', job: 'Encaissements, factures fournisseurs et abonnements.', skills: ['Facturation', 'Rapprochement', 'Abonnements'], tools: ['stripe', 'pennylane', 'qonto'], boss: 'paul', team: [] },
};
