import type { Facing, RoomId } from './rooms';

export type AgentId =
  | 'adrien' | 'lucas' | 'tom' | 'enzo' | 'nina' | 'romain' | 'marc' | 'yanis' | 'lou' | 'chloe' | 'sarah'
  | 'maxime' | 'victor' | 'camille' | 'lea' | 'hugo' | 'ines' | 'noah' | 'sacha' | 'jules' | 'mila'
  | 'clara' | 'theo' | 'ana' | 'malo' | 'zoe' | 'ilan' | 'paul' | 'jade';

export type HairStyle = 'short' | 'cap' | 'long' | 'bald' | 'bun' | 'pony' | 'curly' | 'bob' | 'beanie';
export type ScreenKind =
  | 'code' | 'video' | 'grid' | 'crm' | 'sheet' | 'social' | 'chart' | 'design' | 'ai' | 'game' | 'tests'
  | 'news' | 'cal' | 'map';
export type Accessory =
  | 'coffee' | 'papers' | 'plant' | 'trophy' | 'lamp' | 'phone' | 'calc' | 'sd' | 'cam' | 'tablet'
  | 'figure' | 'duck' | 'pad' | 'spk' | 'spk2';

export interface Seat {
  x: number;
  y: number;
  facing: Facing;
  deskWidth?: number;
  screens: number;
  screen: ScreenKind;
  approach?: [number, number];
  boss?: boolean;
  laptop?: boolean;
  accessories: Accessory[];
}

export interface Look {
  hair: HairStyle;
  hairColor: string;
  skin: string;
  shirt: string;
  pants: string;
  extras: {
    glasses?: true; beard?: true; headset?: true; phones?: string; tie?: true; jacket?: true;
    hoodie?: true; cap?: string; beanie?: string;
  };
}

export interface AgentDef {
  id: AgentId;
  defaultName: string;
  room: RoomId;
  seat: Seat;
  look: Look;
}

/** Rectangle du bureau [x, y, largeur, profondeur] : le bureau est devant le siège, côté écran. */
export function deskRect(seat: Seat): [x: number, y: number, w: number, d: number] {
  const W = seat.deskWidth ?? 1.8;
  const D = 0.85;
  switch (seat.facing) {
    case 'N': return [seat.x - W / 2, seat.y - 1.35, W, D];
    case 'S': return [seat.x - W / 2, seat.y + 0.5, W, D];
    case 'W': return [seat.x - 1.35, seat.y - W / 2, D, W];
    case 'E': return [seat.x + 0.5, seat.y - W / 2, D, W];
  }
}

export const AGENTS: AgentDef[] = [
  {
    id: 'adrien', defaultName: 'Adrien', room: 'adrien',
    seat: { x: 3.4, y: 2.5, facing: 'S', deskWidth: 2.6, screens: 2, screen: 'cal', approach: [5.4, 2.5], boss: true, accessories: ['trophy', 'papers'] },
    look: { hair: 'short', hairColor: '#3a2416', skin: '#f1c7a3', shirt: '#c0392b', pants: '#2f3552', extras: { jacket: true } },
  },
  {
    id: 'lucas', defaultName: 'Lucas', room: 'terrain',
    seat: { x: 9.6, y: 3.3, facing: 'N', screens: 1, screen: 'video', accessories: ['cam', 'coffee'] },
    look: { hair: 'cap', hairColor: '#5a3a22', skin: '#e8b48f', shirt: '#e8734a', pants: '#3a5a8c', extras: { cap: '#1d1d1f' } },
  },
  {
    id: 'tom', defaultName: 'Tom', room: 'terrain',
    seat: { x: 11.7, y: 3.3, facing: 'N', screens: 2, screen: 'video', accessories: ['sd'] },
    look: { hair: 'cap', hairColor: '#d9b26a', skin: '#f6d2b4', shirt: '#e8734a', pants: '#24222b', extras: { cap: '#e05a4f' } },
  },
  {
    id: 'enzo', defaultName: 'Enzo', room: 'terrain',
    seat: { x: 15.6, y: 3.2, facing: 'W', screens: 1, screen: 'map', accessories: ['cam'] },
    look: { hair: 'cap', hairColor: '#1c1c1c', skin: '#c98e66', shirt: '#e8734a', pants: '#3a5a8c', extras: { cap: '#f2b544' } },
  },
  {
    id: 'nina', defaultName: 'Nina', room: 'derush',
    seat: { x: 3.2, y: 10.3, facing: 'N', deskWidth: 2.8, screens: 3, screen: 'grid', accessories: ['sd', 'coffee'] },
    look: { hair: 'long', hairColor: '#8a5a2b', skin: '#f6d2b4', shirt: '#f0965a', pants: '#2f3552', extras: { glasses: true } },
  },
  {
    id: 'romain', defaultName: 'Romain', room: 'ventes',
    seat: { x: 9.4, y: 10.6, facing: 'E', screens: 1, screen: 'crm', accessories: ['phone', 'papers'] },
    look: { hair: 'short', hairColor: '#2b1d14', skin: '#dca37c', shirt: '#e05a4f', pants: '#24222b', extras: { headset: true } },
  },
  {
    id: 'marc', defaultName: 'Marc', room: 'compta',
    seat: { x: 14.2, y: 10.4, facing: 'N', screens: 1, screen: 'sheet', accessories: ['calc', 'papers'] },
    look: { hair: 'bald', hairColor: '#6b6b6b', skin: '#f1c7a3', shirt: '#c99a3a', pants: '#b49a74', extras: { glasses: true } },
  },
  {
    id: 'yanis', defaultName: 'Yanis', room: 'montage',
    seat: { x: 2.8, y: 17.2, facing: 'N', deskWidth: 2.4, screens: 2, screen: 'video', accessories: ['spk', 'spk2'] },
    look: { hair: 'bun', hairColor: '#1c1c1c', skin: '#8d5a3b', shirt: '#d9603b', pants: '#24222b', extras: {} },
  },
  {
    id: 'lou', defaultName: 'Lou', room: 'montage',
    seat: { x: 7.6, y: 17.0, facing: 'W', screens: 1, screen: 'video', accessories: ['coffee'] },
    look: { hair: 'long', hairColor: '#c0392b', skin: '#f6d2b4', shirt: '#d9603b', pants: '#3a5a8c', extras: {} },
  },
  {
    id: 'chloe', defaultName: 'Chloé', room: 'reseaux',
    seat: { x: 11.7, y: 17.1, facing: 'N', screens: 1, screen: 'social', accessories: ['phone', 'plant'] },
    look: { hair: 'long', hairColor: '#e8d5a8', skin: '#f1c7a3', shirt: '#ef6f9a', pants: '#2f3552', extras: {} },
  },
  {
    id: 'sarah', defaultName: 'Sarah', room: 'reseaux',
    seat: { x: 15.7, y: 17.0, facing: 'S', screens: 1, screen: 'social', approach: [14.3, 17.0], accessories: ['phone'] },
    look: { hair: 'bun', hairColor: '#5a3a22', skin: '#c98e66', shirt: '#ef6f9a', pants: '#24222b', extras: {} },
  },
  {
    id: 'maxime', defaultName: 'Maxime', room: 'ceo',
    seat: { x: 43.4, y: 2.5, facing: 'S', deskWidth: 2.6, screens: 2, screen: 'chart', approach: [45.4, 2.5], boss: true, accessories: ['lamp', 'coffee'] },
    look: { hair: 'short', hairColor: '#2b1d14', skin: '#f1c7a3', shirt: '#1f2a44', pants: '#24222b', extras: { hoodie: true } },
  },
  {
    id: 'victor', defaultName: 'Victor', room: 'cto',
    seat: { x: 32.3, y: 3.0, facing: 'E', screens: 2, screen: 'code', accessories: ['coffee'] },
    look: { hair: 'short', hairColor: '#4a2f1d', skin: '#e8b48f', shirt: '#5b8def', pants: '#2f3552', extras: { beard: true } },
  },
  {
    id: 'camille', defaultName: 'Camille', room: 'cmo',
    seat: { x: 37.8, y: 2.8, facing: 'S', screens: 1, screen: 'social', laptop: true, approach: [39.6, 2.8], accessories: ['plant', 'papers'] },
    look: { hair: 'long', hairColor: '#a0522d', skin: '#f6d2b4', shirt: '#b06cf0', pants: '#24222b', extras: {} },
  },
  {
    id: 'lea', defaultName: 'Léa', room: 'web',
    seat: { x: 32.6, y: 8.9, facing: 'S', screens: 1, screen: 'code', approach: [34.2, 8.9], accessories: ['plant'] },
    look: { hair: 'pony', hairColor: '#d9b26a', skin: '#f1c7a3', shirt: '#4a8fe8', pants: '#3a5a8c', extras: {} },
  },
  {
    id: 'hugo', defaultName: 'Hugo', room: 'web',
    seat: { x: 32.6, y: 11.6, facing: 'N', screens: 2, screen: 'code', accessories: ['coffee'] },
    look: { hair: 'short', hairColor: '#8a5a2b', skin: '#dca37c', shirt: '#4a8fe8', pants: '#24222b', extras: { phones: '#e85a9a' } },
  },
  {
    id: 'ines', defaultName: 'Inès', room: 'web',
    seat: { x: 37.8, y: 10.6, facing: 'W', screens: 1, screen: 'design', accessories: ['tablet'] },
    look: { hair: 'long', hairColor: '#1c1c1c', skin: '#c98e66', shirt: '#4a8fe8', pants: '#2f3552', extras: {} },
  },
  {
    id: 'noah', defaultName: 'Noah', room: 'ia',
    seat: { x: 42.0, y: 10.3, facing: 'N', screens: 2, screen: 'ai', accessories: ['figure'] },
    look: { hair: 'curly', hairColor: '#2b1d14', skin: '#8d5a3b', shirt: '#8b6cf0', pants: '#24222b', extras: {} },
  },
  {
    id: 'sacha', defaultName: 'Sacha', room: 'ia',
    seat: { x: 45.9, y: 10.4, facing: 'W', screens: 1, screen: 'ai', accessories: ['coffee'] },
    look: { hair: 'short', hairColor: '#e8d5a8', skin: '#f6d2b4', shirt: '#8b6cf0', pants: '#3a5a8c', extras: { glasses: true } },
  },
  {
    id: 'jules', defaultName: 'Jules', room: 'jeux',
    seat: { x: 32.3, y: 16.9, facing: 'N', screens: 2, screen: 'game', accessories: ['pad'] },
    look: { hair: 'cap', hairColor: '#5a3a22', skin: '#e8b48f', shirt: '#33b89a', pants: '#24222b', extras: { cap: '#33b89a' } },
  },
  {
    id: 'mila', defaultName: 'Mila', room: 'jeux',
    seat: { x: 35.0, y: 17.3, facing: 'S', screens: 1, screen: 'game', approach: [33.7, 17.3], accessories: ['figure'] },
    look: { hair: 'bun', hairColor: '#c0392b', skin: '#f1c7a3', shirt: '#33b89a', pants: '#2f3552', extras: {} },
  },
  {
    id: 'clara', defaultName: 'Clara', room: 'design',
    seat: { x: 38.3, y: 16.9, facing: 'N', screens: 1, screen: 'design', accessories: ['tablet', 'plant'] },
    look: { hair: 'bob', hairColor: '#1c1c1c', skin: '#dca37c', shirt: '#e85a9a', pants: '#24222b', extras: {} },
  },
  {
    id: 'theo', defaultName: 'Théo', room: 'design',
    seat: { x: 41.2, y: 17.4, facing: 'W', screens: 1, screen: 'design', accessories: ['lamp'] },
    look: { hair: 'beanie', hairColor: '#8a5a2b', skin: '#f6d2b4', shirt: '#e85a9a', pants: '#3a5a8c', extras: { beanie: '#f2b544' } },
  },
  {
    id: 'ana', defaultName: 'Ana', room: 'tests',
    seat: { x: 44.2, y: 16.9, facing: 'N', screens: 1, screen: 'tests', accessories: ['duck'] },
    look: { hair: 'pony', hairColor: '#4a2f1d', skin: '#c98e66', shirt: '#f0a93c', pants: '#2f3552', extras: {} },
  },
  {
    id: 'malo', defaultName: 'Malo', room: 'tests',
    seat: { x: 46.4, y: 17.8, facing: 'W', screens: 1, screen: 'tests', accessories: ['coffee'] },
    look: { hair: 'short', hairColor: '#d9b26a', skin: '#f1c7a3', shirt: '#f0a93c', pants: '#24222b', extras: {} },
  },
  {
    id: 'zoe', defaultName: 'Zoé', room: 'veille',
    seat: { x: 32.6, y: 23.4, facing: 'S', screens: 1, screen: 'news', accessories: ['papers'] },
    look: { hair: 'bob', hairColor: '#a0522d', skin: '#f6d2b4', shirt: '#3fbfdc', pants: '#2f3552', extras: { glasses: true } },
  },
  {
    id: 'ilan', defaultName: 'Ilan', room: 'veille',
    seat: { x: 35.4, y: 23.4, facing: 'S', screens: 2, screen: 'news', accessories: ['coffee'] },
    look: { hair: 'curly', hairColor: '#1c1c1c', skin: '#8d5a3b', shirt: '#3fbfdc', pants: '#3a5a8c', extras: {} },
  },
  {
    id: 'paul', defaultName: 'Paul', room: 'finance',
    seat: { x: 40.7, y: 23.4, facing: 'S', screens: 1, screen: 'chart', accessories: ['calc'] },
    look: { hair: 'short', hairColor: '#5a3a22', skin: '#e8b48f', shirt: '#5bb85b', pants: '#b49a74', extras: { tie: true } },
  },
  {
    id: 'jade', defaultName: 'Jade', room: 'finance',
    seat: { x: 42.9, y: 23.4, facing: 'S', screens: 1, screen: 'sheet', accessories: ['plant'] },
    look: { hair: 'long', hairColor: '#2b1d14', skin: '#c98e66', shirt: '#5bb85b', pants: '#24222b', extras: {} },
  },
];
