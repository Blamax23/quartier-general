export type ToolId =
  | 'github' | 'vercel' | 'supabase' | 'stripe' | 'claude' | 'claude-code' | 'claude-console'
  | 'notion' | 'linear' | 'sentry' | 'figma' | 'canva'
  | 'google-drive' | 'google-sheets' | 'google-agenda' | 'gmail' | 'google-maps' | 'google-analytics'
  | 'whatsapp' | 'telegram' | 'instagram' | 'tiktok' | 'youtube-studio' | 'meta-business-suite' | 'linkedin' | 'x'
  | 'frame-io' | 'davinci-resolve' | 'premiere-pro' | 'photoshop'
  | 'qonto' | 'pennylane' | 'sendcloud' | 'openrouter' | 'hugging-face' | 'jupyter'
  | 'godot' | 'itch-io' | 'playwright' | 'testflight' | 'perplexity' | 'feedly' | 'adrille-rallye';

export type ConnectorKind = 'officiel' | 'api' | 'communautaire';

export interface Tool {
  id: ToolId;
  name: string;
  category: string;
  connector: ConnectorKind;
  /** Chemin du logo embarqué, ou null : la tuile affiche alors le monogramme. */
  logo: string | null;
  /** Fond de la tuile (blanc ou couleur de marque pour les logos, couleur de marque sinon). */
  tileBg: string;
  monogram: string;
  /** Couleur du monogramme (sur `tileBg` pour les tuiles sans logo, de repli sinon). */
  monoFg: string;
}

type Row = [
  id: ToolId, name: string, category: string, connector: ConnectorKind,
  tileBg: string, monogram: string, monoFg: string,
];

const NO_LOGO: ReadonlySet<ToolId> = new Set<ToolId>(['frame-io', 'pennylane', 'sendcloud', 'testflight', 'adrille-rallye']);

const ROWS: Row[] = [
  ['github', 'GitHub', 'Code', 'officiel', '#ffffff', 'GH', '#24292f'],
  ['vercel', 'Vercel', 'Hébergement', 'officiel', '#ffffff', '▲', '#000000'],
  ['supabase', 'Supabase', 'Base de données', 'officiel', '#ffffff', 'SB', '#11331f'],
  ['stripe', 'Stripe', 'Paiements', 'officiel', '#635bff', 'S', '#ffffff'],
  ['claude', 'Claude', 'IA', 'officiel', '#ffffff', 'CL', '#d97757'],
  ['claude-code', 'Claude Code', 'IA · Code', 'officiel', '#1d1d1f', 'CC', '#d97757'],
  ['claude-console', 'Claude Console', 'IA · Coûts', 'officiel', '#f2ead8', 'API', '#d97757'],
  ['notion', 'Notion', 'Docs', 'officiel', '#ffffff', 'N', '#1d1d1f'],
  ['linear', 'Linear', 'Tickets', 'officiel', '#ffffff', 'L', '#5e6ad2'],
  ['sentry', 'Sentry', 'Erreurs', 'officiel', '#ffffff', 'SE', '#362d59'],
  ['figma', 'Figma', 'Design', 'officiel', '#ffffff', 'FG', '#ff7262'],
  ['canva', 'Canva', 'Design', 'officiel', '#ffffff', 'CA', '#00c4cc'],
  ['google-drive', 'Google Drive', 'Google', 'officiel', '#ffffff', 'GD', '#1fa463'],
  ['google-sheets', 'Google Sheets', 'Google', 'officiel', '#0f9d58', 'GS', '#ffffff'],
  ['google-agenda', 'Google Agenda', 'Google', 'officiel', '#ffffff', '31', '#4285f4'],
  ['gmail', 'Gmail', 'Google', 'officiel', '#ffffff', 'M', '#ea4335'],
  ['google-maps', 'Google Maps', 'Google', 'api', '#ffffff', 'GM', '#34a853'],
  ['google-analytics', 'Google Analytics', 'Google', 'officiel', '#ffffff', 'GA', '#f9ab00'],
  ['whatsapp', 'WhatsApp', 'Messagerie', 'api', '#ffffff', 'WA', '#25d366'],
  ['telegram', 'Telegram', 'Messagerie', 'api', '#ffffff', 'TG', '#26a5e4'],
  ['instagram', 'Instagram', 'Réseaux', 'api', '#ffffff', 'IG', '#e1306c'],
  ['tiktok', 'TikTok', 'Réseaux', 'api', '#ffffff', 'TT', '#010101'],
  ['youtube-studio', 'YouTube Studio', 'Réseaux', 'api', '#ffffff', '▶', '#ff0000'],
  ['meta-business-suite', 'Meta Business Suite', 'Réseaux', 'api', '#ffffff', 'MB', '#0866ff'],
  ['linkedin', 'LinkedIn', 'Réseaux', 'api', '#ffffff', 'IN', '#0a66c2'],
  ['x', 'X', 'Réseaux', 'api', '#000000', 'X', '#ffffff'],
  ['frame-io', 'Frame.io', 'Vidéo', 'officiel', '#5b53ff', 'FR', '#ffffff'],
  ['davinci-resolve', 'DaVinci Resolve', 'Vidéo', 'communautaire', '#233a51', 'DR', '#ffffff'],
  ['premiere-pro', 'Premiere Pro', 'Vidéo', 'communautaire', '#ffffff', 'PR', '#00005b'],
  ['photoshop', 'Photoshop', 'Design', 'api', '#ffffff', 'PS', '#001e36'],
  ['qonto', 'Qonto', 'Banque', 'officiel', '#1d1d1b', 'Q', '#ffffff'],
  ['pennylane', 'Pennylane', 'Compta', 'api', '#00b884', 'PL', '#ffffff'],
  ['sendcloud', 'Sendcloud', 'Livraison', 'api', '#1a8cff', 'SC', '#ffffff'],
  ['openrouter', 'OpenRouter', 'IA', 'api', '#6467f2', 'OR', '#ffffff'],
  ['hugging-face', 'Hugging Face', 'IA', 'officiel', '#ffffff', 'HF', '#3b2a00'],
  ['jupyter', 'Jupyter', 'Data', 'communautaire', '#ffffff', 'JP', '#f37626'],
  ['godot', 'Godot', 'Jeux', 'communautaire', '#ffffff', 'GO', '#478cbf'],
  ['itch-io', 'itch.io', 'Jeux', 'api', '#fa5c5c', 'IO', '#ffffff'],
  ['playwright', 'Playwright', 'Tests', 'officiel', '#ffffff', 'PW', '#2ead33'],
  ['testflight', 'TestFlight', 'Tests', 'api', '#0d96f6', 'TF', '#ffffff'],
  ['perplexity', 'Perplexity', 'Recherche', 'officiel', '#ffffff', 'PX', '#20808d'],
  ['feedly', 'Feedly', 'Veille', 'api', '#2bb24c', 'FD', '#ffffff'],
  ['adrille-rallye', 'Adrille Rallye', 'Maison', 'api', '#e8734a', 'AR', '#ffffff'],
];

export const TOOLS: Tool[] = ROWS.map(([id, name, category, connector, tileBg, monogram, monoFg]) => ({
  id,
  name,
  category,
  connector,
  logo: NO_LOGO.has(id) ? null : `/logos/${id}.svg`,
  tileBg,
  monogram,
  monoFg,
}));
