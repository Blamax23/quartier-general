import type { Facing, RoomId } from './rooms';

export type BoardKind =
  | 'arch' | 'kanban' | 'bugs' | 'pilots' | 'map' | 'mood' | 'chart' | 'cork' | 'swatch' | 'news';

/**
 * Éléments de décor purement paramétriques (position, taille, couleur).
 * Les meubles dessinés sur mesure (machine à café, babyfoot, voiture…) restent dans le code de décor.
 */
export type Prop =
  | { kind: 'plant'; room: RoomId; x: number; y: number; variant: 'tall' | 'small' | 'cactus' }
  | { kind: 'board'; room: RoomId; x: number; y: number; w: number; h: number; board: BoardKind; along: 'x' | 'y' }
  | { kind: 'rack'; room: RoomId; x: number; y: number; w: number; d: number; h: number; color: string }
  | { kind: 'shelf'; room: RoomId; x: number; y: number; w: number; d: number; h: number; along: 'x' | 'y'; color: string }
  | { kind: 'cabinet'; room: RoomId; x: number; y: number; w: number; d: number; h: number; along: 'x' | 'y'; color: string }
  | { kind: 'table'; room: RoomId; x: number; y: number; w: number; d: number; h: number; color: string }
  | { kind: 'chair'; room: RoomId; x: number; y: number; facing: Facing; color: string };

const plant = (room: RoomId, x: number, y: number, variant: 'tall' | 'small' | 'cactus'): Prop => ({ kind: 'plant', room, x, y, variant });
const board = (room: RoomId, x: number, y: number, w: number, h: number, b: BoardKind, along: 'x' | 'y' = 'x'): Prop => ({ kind: 'board', room, x, y, w, h, board: b, along });
const rack = (room: RoomId, x: number, y: number, w: number, d: number, h: number, color: string): Prop => ({ kind: 'rack', room, x, y, w, d, h, color });
const shelf = (room: RoomId, x: number, y: number, w: number, d: number, h: number, color: string): Prop => ({ kind: 'shelf', room, x, y, w, d, h, along: 'x', color });
const table = (room: RoomId, x: number, y: number, w: number, d: number, h: number, color: string): Prop => ({ kind: 'table', room, x, y, w, d, h, color });
const chair = (room: RoomId, x: number, y: number, facing: Facing, color: string): Prop => ({ kind: 'chair', room, x, y, facing, color });

export const PROPS: Prop[] = [
  // Adrien
  shelf('adrien', 1.2, 1.15, 1.6, 0.5, 22, '#5a3d2b'),
  plant('adrien', 1.2, 4.9, 'tall'),
  chair('adrien', 3.4, 4.55, 'N', '#7a2f2a'),
  // Terrain
  board('terrain', 8.2, 1.15, 1.0, 14, 'map'),
  // Dérush
  rack('derush', 5.7, 8.2, 1.1, 0.7, 30, '#2b2d33'),
  table('derush', 5.3, 10.6, 1.3, 0.8, 8, '#9aa3ad'),
  board('derush', 1.2, 8.15, 1.4, 12, 'cork'),
  plant('derush', 1.2, 12.0, 'small'),
  // Ventes
  board('ventes', 10.4, 8.15, 1.5, 14, 'pilots'),
  plant('ventes', 11.2, 12.1, 'small'),
  // Compta
  { kind: 'cabinet', room: 'compta', x: 15.6, y: 8.15, w: 1.3, d: 0.6, h: 18, along: 'x', color: '#9aa3ad' },
  plant('compta', 13.2, 12.0, 'cactus'),
  // Réseaux
  plant('reseaux', 10.2, 15.2, 'small'),
  // Café
  table('cafe', 24.2, 3.8, 1.2, 1.0, 14, '#c8955f'),
  plant('cafe', 19.7, 4.8, 'tall'),
  plant('cafe', 28.0, 1.3, 'small'),
  // Cuisine
  table('cuisine', 22.4, 10.6, 3.8, 1.5, 10, '#c8955f'),
  chair('cuisine', 23.2, 12.7, 'N', '#c8955f'),
  chair('cuisine', 24.3, 12.7, 'N', '#c8955f'),
  chair('cuisine', 25.4, 12.7, 'N', '#c8955f'),
  plant('cuisine', 19.7, 12.8, 'tall'),
  // Détente
  shelf('detente', 19.7, 15.7, 1.1, 0.5, 24, '#8a5a3b'),
  plant('detente', 19.8, 19.2, 'tall'),
  // Box d'appel
  chair('box', 26.95, 23.55, 'S', '#e8734a'),
  // CTO
  board('cto', 31.3, 1.15, 2.3, 14, 'arch'),
  rack('cto', 34.7, 1.2, 0.7, 0.7, 26, '#22252e'),
  plant('cto', 31.2, 5.0, 'small'),
  // CMO
  board('cmo', 36.3, 1.15, 2.4, 14, 'mood'),
  board('cmo', 39.4, 4.2, 1.0, 10, 'chart'),
  plant('cmo', 40.0, 1.2, 'tall'),
  // CEO
  shelf('ceo', 41.2, 1.15, 1.8, 0.5, 22, '#5a3b28'),
  plant('ceo', 46.4, 1.3, 'tall'),
  // Studio Web
  board('web', 34.6, 8.15, 1.9, 14, 'kanban'),
  plant('web', 39.0, 12.1, 'small'),
  plant('web', 31.2, 12.2, 'small'),
  // Labo IA
  rack('ia', 44.9, 8.15, 0.95, 0.7, 32, '#1a1430'),
  rack('ia', 45.95, 8.15, 0.95, 0.7, 32, '#1a1430'),
  plant('ia', 40.7, 12.1, 'cactus'),
  // Atelier Jeux
  shelf('jeux', 31.2, 15.15, 1.4, 0.45, 22, '#33b89a'),
  // Design
  board('design', 39.0, 15.15, 2.6, 14, 'swatch'),
  plant('design', 37.2, 19.1, 'tall'),
  // Tests
  board('tests', 44.8, 15.15, 2.2, 14, 'bugs'),
  plant('tests', 43.2, 15.2, 'small'),
  // Veille
  board('veille', 31.3, 21.65, 2.2, 12, 'news'),
  plant('veille', 37.9, 24.2, 'small'),
  // Finance
  board('finance', 44.6, 21.65, 1.8, 12, 'chart'),
  plant('finance', 39.7, 24.2, 'cactus'),
];
