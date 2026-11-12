import type { Facing, RoomId } from './rooms';

export interface Spot {
  room: RoomId;
  p: [x: number, y: number];
  facing: Facing;
  /** Verbe d'action à la 3e personne, pour le journal et la fiche. */
  txt: string;
  emoji: string;
  hold?: 'mug' | 'paper';
  cafe?: true; water?: true; frigo?: true; micro?: true; sit?: true; hide?: true; wc?: true; print?: true;
}

/** Points où les agents font une pause (hors de leur bureau). */
export const SPOTS: Spot[] = [
  { room: 'cafe', p: [21.0, 2.8], facing: 'N', txt: 'prend un café', emoji: '☕', cafe: true, hold: 'mug' },
  { room: 'cafe', p: [22.6, 3.0], facing: 'N', txt: 'discute devant la machine', emoji: '💬', cafe: true, hold: 'mug' },
  { room: 'cafe', p: [27.2, 2.7], facing: 'N', txt: 'remplit sa gourde', emoji: '💧' },
  { room: 'cafe', p: [25.7, 4.3], facing: 'W', txt: 'boit son café debout', emoji: '☕', hold: 'mug' },
  { room: 'cafe', p: [20.6, 5.0], facing: 'W', txt: 'arrose les plantes', emoji: '🪴', water: true },
  { room: 'cuisine', p: [27.7, 9.8], facing: 'N', txt: 'fouille le frigo', emoji: '🧊', frigo: true },
  { room: 'cuisine', p: [22.6, 9.7], facing: 'N', txt: 'réchauffe son plat', emoji: '🍲', micro: true },
  { room: 'cuisine', p: [24.8, 9.7], facing: 'N', txt: 'fait la vaisselle', emoji: '🧽' },
  { room: 'cuisine', p: [23.2, 12.7], facing: 'N', txt: 'déjeune en cuisine', emoji: '🥪', sit: true },
  { room: 'cuisine', p: [25.4, 12.7], facing: 'N', txt: 'déjeune en cuisine', emoji: '🥗', sit: true },
  { room: 'cuisine', p: [20.7, 13.0], facing: 'W', txt: 'arrose les plantes', emoji: '🪴', water: true },
  { room: 'detente', p: [20.45, 17.05], facing: 'E', txt: 'joue au babyfoot', emoji: '⚽' },
  { room: 'detente', p: [24.15, 17.05], facing: 'W', txt: 'joue au babyfoot', emoji: '⚽' },
  { room: 'detente', p: [26.9, 16.95], facing: 'S', txt: 'fait une pause sur le canapé', emoji: '😌', sit: true },
  { room: 'detente', p: [24.8, 17.0], facing: 'N', txt: 'regarde la télé', emoji: '📺' },
  { room: 'wc', p: [20.15, 23.6], facing: 'S', txt: 'est aux toilettes', emoji: '', hide: true, wc: true },
  { room: 'print', p: [24.5, 22.6], facing: 'S', txt: 'récupère ses impressions', emoji: '🖨️', print: true, hold: 'paper' },
  { room: 'box', p: [26.95, 23.55], facing: 'S', txt: 'passe un appel dans le box', emoji: '📞', sit: true },
];
