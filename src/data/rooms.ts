export type Wing = 'video' | 'dev';
export type Facing = 'N' | 'S' | 'E' | 'W';

export type RoomId =
  | 'adrien' | 'terrain' | 'derush' | 'ventes' | 'compta' | 'montage' | 'reseaux' | 'parking'
  | 'cafe' | 'cuisine' | 'detente' | 'wc' | 'print' | 'box'
  | 'cto' | 'cmo' | 'ceo' | 'web' | 'ia' | 'jeux' | 'design' | 'tests' | 'veille' | 'finance';

export interface Floor {
  kind: 'carpet' | 'wood' | 'check' | 'tile' | 'asphalt';
  color?: string;
  color2?: string;
}

export interface Room {
  id: RoomId;
  /** x, y, largeur, hauteur en cases de la grille 48 × 26. */
  rect: [x: number, y: number, w: number, h: number];
  color: string;
  floor: Floor;
  role?: string;
  common?: boolean;
  solid?: boolean;
  wing: Wing | 'common';
}

type RoomInput = Omit<Room, 'wing'>;

/** x < 18 : aile vidéo ; 18 ≤ x < 30 : espaces communs ; x ≥ 30 : aile dev. */
function wingOf(x: number): Room['wing'] {
  return x < 18 ? 'video' : x < 30 ? 'common' : 'dev';
}

const RAW: RoomInput[] = [
  { id: 'adrien', rect: [1, 1, 6, 5], color: '#f2b544', floor: { kind: 'wood', color: '#8a5a3b' }, role: 'CEO vidéo' },
  { id: 'terrain', rect: [8, 1, 9, 5], color: '#e8734a', floor: { kind: 'carpet', color: '#d9a27f' }, role: 'Vidéaste terrain' },
  { id: 'derush', rect: [1, 8, 6, 5], color: '#f0965a', floor: { kind: 'carpet', color: '#d8b08a' }, role: 'Dérush & tri des vidéos' },
  { id: 'ventes', rect: [8, 8, 4, 5], color: '#e05a4f', floor: { kind: 'carpet', color: '#d99a8f' }, role: 'Ventes aux pilotes' },
  { id: 'compta', rect: [13, 8, 4, 5], color: '#c99a3a', floor: { kind: 'carpet', color: '#cdbb8a' }, role: 'Comptabilité vidéo' },
  { id: 'montage', rect: [1, 15, 8, 5], color: '#d9603b', floor: { kind: 'carpet', color: '#5a4d6e' }, role: 'Montage' },
  { id: 'reseaux', rect: [10, 15, 7, 5], color: '#ef6f9a', floor: { kind: 'carpet', color: '#e8a6bf' }, role: 'Réseaux sociaux' },
  { id: 'parking', rect: [1, 21.5, 16, 3.5], color: '#8b93a1', floor: { kind: 'asphalt' }, common: true, solid: true },
  { id: 'cafe', rect: [19.5, 1, 9, 5], color: '#62b37c', floor: { kind: 'wood', color: '#b07c4f' }, common: true },
  { id: 'cuisine', rect: [19.5, 8, 9, 6], color: '#62b37c', floor: { kind: 'check', color: '#f2f2ee', color2: '#3a3a40' }, common: true },
  { id: 'detente', rect: [19.5, 15.5, 9, 4.5], color: '#62b37c', floor: { kind: 'carpet', color: '#7fb487' }, common: true },
  { id: 'wc', rect: [19.5, 21.5, 3.5, 3.5], color: '#93a3b5', floor: { kind: 'tile', color: '#e9f1f5' }, common: true, solid: true },
  { id: 'print', rect: [23.5, 21.5, 2.3, 3.5], color: '#93a3b5', floor: { kind: 'carpet', color: '#a9b0ba' }, common: true },
  { id: 'box', rect: [26.3, 21.5, 2.2, 3.5], color: '#93a3b5', floor: { kind: 'carpet', color: '#6f7f95' }, common: true },
  { id: 'cto', rect: [31, 1, 4.5, 5], color: '#5b8def', floor: { kind: 'carpet', color: '#9bb4e6' }, role: 'CTO' },
  { id: 'cmo', rect: [36, 1, 4.5, 5], color: '#b06cf0', floor: { kind: 'carpet', color: '#c9a6ec' }, role: 'CMO' },
  { id: 'ceo', rect: [41, 1, 6, 5], color: '#f2c94c', floor: { kind: 'wood', color: '#7a4f36' }, role: 'CEO' },
  { id: 'web', rect: [31, 8, 8.5, 5], color: '#4a8fe8', floor: { kind: 'carpet', color: '#a9c4ef' }, role: 'Studio Web' },
  { id: 'ia', rect: [40.5, 8, 6.5, 5], color: '#8b6cf0', floor: { kind: 'carpet', color: '#3b3459' }, role: 'Labo IA' },
  { id: 'jeux', rect: [31, 15, 5, 5], color: '#33b89a', floor: { kind: 'carpet', color: '#7fd1bd' }, role: 'Atelier Jeux' },
  { id: 'design', rect: [37, 15, 5, 5], color: '#e85a9a', floor: { kind: 'wood', color: '#d9b48c' }, role: 'Design' },
  { id: 'tests', rect: [43, 15, 4, 5], color: '#f0a93c', floor: { kind: 'carpet', color: '#efcf8f' }, role: 'Tests & qualité' },
  { id: 'veille', rect: [31, 21.5, 7.5, 3.5], color: '#3fbfdc', floor: { kind: 'carpet', color: '#9fd6e6' }, role: 'Veille' },
  { id: 'finance', rect: [39.5, 21.5, 7.5, 3.5], color: '#5bb85b', floor: { kind: 'carpet', color: '#a7d39f' }, role: 'Finance' },
];

export const ROOMS: Room[] = RAW.map((r) => ({ ...r, wing: wingOf(r.rect[0]) }));
