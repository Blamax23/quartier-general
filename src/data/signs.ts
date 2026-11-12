import type { RoomId } from './rooms';

export type IconName =
  | 'flag' | 'cam' | 'disk' | 'phone' | 'coin' | 'clap' | 'play' | 'P' | 'cup' | 'fork' | 'ball' | 'printer'
  | 'gear' | 'mega' | 'crown' | 'code' | 'chip' | 'pad' | 'brush' | 'bug' | 'eye' | 'euro' | 'tel' | 'wc';

/** Icônes 7 × 7 : `#` = couleur du texte, `w` = blanc, `o` = couleur d'accent, `.` = transparent. */
export const ICONS: Record<IconName, string[]> = {
  flag: ['#w#w#w.', 'w#w#w#.', '#w#w#w.', 'w#w#w#.', 'o......', 'o......', 'o......'],
  cam: ['.......', '..##...', '######.', '##ww###', '##ww###', '######.', '.......'],
  disk: ['#######', '#.....#', '#.###.#', '#.###.#', '#.....#', '#.#..##', '#######'],
  phone: ['##.....', '###....', '.##....', '..##...', '...##.#', '....###', '.....##'],
  coin: ['..###..', '.#ooo#.', '#oo#oo#', '#o###o#', '#oo#oo#', '.#ooo#.', '..###..'],
  clap: ['#w#w#w#', 'w#w#w#w', '#######', '#.....#', '#.....#', '#.....#', '#######'],
  play: ['#......', '###....', '#####..', '#######', '#####..', '###....', '#......'],
  P: ['#####..', '##..##.', '##..##.', '#####..', '##.....', '##.....', '##.....'],
  cup: ['.o.o...', '..o.o..', '.......', '######.', '#....##', '#....#.', '.####..'],
  fork: ['#.#..#.', '#.#.##.', '###.##.', '.#..##.', '.#...#.', '.#...#.', '.#...#.'],
  ball: ['..###..', '.#w#w#.', '#w###w#', '##w#w##', '#w###w#', '.#w#w#.', '..###..'],
  printer: ['..www..', '..w.w..', '#######', '#.....#', '#######', '.#####.', '.......'],
  gear: ['..#.#..', '.#####.', '##...##', '.#.#.#.', '##...##', '.#####.', '..#.#..'],
  mega: ['....##.', '...###.', '#####.#', '####..#', '#####.#', '..#.##.', '..#.#..'],
  crown: ['#..#..#', '##.#.##', '#######', '#o#o#o#', '#######', '.......', '.......'],
  code: ['..#.#..', '.#...#.', '#.....#', '.#...#.', '..#.#..', '.......', '.......'],
  chip: ['.#.#.#.', '#######', '.#ooo#.', '##o#o##', '.#ooo#.', '#######', '.#.#.#.'],
  pad: ['.......', '.#####.', '#o#####', 'ooo#w#w', '#o#####', '.#...#.', '.......'],
  brush: ['......#', '.....#.', '....#..', '...#...', '..oo...', '.ooo...', 'oo.....'],
  bug: ['.#...#.', '..###..', '.#####.', '#.###.#', '.#####.', '#.###.#', '.#...#.'],
  eye: ['.......', '..###..', '.#...#.', '#..#..#', '.#...#.', '..###..', '.......'],
  euro: ['..####.', '.#.....', '#####..', '.#.....', '#####..', '.#.....', '..####.'],
  tel: ['.#####.', '#.....#', '#.###.#', '.#####.', '.#.#.#.', '.#####.', '.#####.'],
  wc: ['.#...#.', '###.###', '.#...#.', '###.###', '.#.#.#.', '.#.#.#.', '.......'],
};

export interface SignStyle {
  /** Texte de l'enseigne (vide : icône seule). */
  t: string;
  i: IconName | null;
  bg: string;
  fg: string;
  /** Couleur de bordure, ou motif : 'check' | 'rainbow' | 'stripes'. */
  bd: string;
  /** Couleur d'accent de l'icône. */
  o?: string;
}

export const SIGNS: Record<RoomId, SignStyle> = {
  adrien: { t: 'ADRIEN · CEO', i: 'flag', bg: '#3b2416', fg: '#f2c94c', bd: '#c99a3a' },
  terrain: { t: 'TERRAIN', i: 'cam', bg: '#ffffff', fg: '#1d1d1f', bd: 'check' },
  derush: { t: 'DÉRUSH', i: 'disk', bg: '#2b2d33', fg: '#ffb347', bd: '#ffb347' },
  ventes: { t: 'VENTES', i: 'phone', bg: '#e05a4f', fg: '#ffffff', bd: '#8e2f28' },
  compta: { t: 'COMPTA', i: 'coin', bg: '#f6edd0', fg: '#6b5420', bd: '#c99a3a', o: '#f2c94c' },
  montage: { t: 'MONTAGE', i: 'clap', bg: '#1d1b22', fg: '#ffffff', bd: '#d9603b' },
  reseaux: { t: 'RÉSEAUX', i: 'play', bg: '#ff4f8b', fg: '#ffffff', bd: '#b8285a' },
  parking: { t: 'PARKING', i: 'P', bg: '#2f6fd6', fg: '#ffffff', bd: '#ffffff' },
  cafe: { t: 'CAFÉ', i: 'cup', bg: '#2f2a26', fg: '#f3e9d2', bd: '#8a5a3b', o: '#cfcfcf' },
  cuisine: { t: 'CUISINE', i: 'fork', bg: '#ffffff', fg: '#c0392b', bd: '#c0392b' },
  detente: { t: 'DÉTENTE', i: 'ball', bg: '#62b37c', fg: '#ffffff', bd: '#2f6b44' },
  wc: { t: 'WC', i: null, bg: '#e9eef2', fg: '#2f3b48', bd: '#2f3b48' },
  print: { t: '', i: 'printer', bg: '#e9eef2', fg: '#2f3b48', bd: '#2f3b48' },
  box: { t: '', i: 'tel', bg: '#2f3b48', fg: '#ffffff', bd: '#9aa3ad' },
  cto: { t: 'CTO', i: 'gear', bg: '#1e2a44', fg: '#7fb4ff', bd: '#5b8def' },
  cmo: { t: 'CMO', i: 'mega', bg: '#f6ecff', fg: '#7b3fc0', bd: '#b06cf0' },
  ceo: { t: 'CEO', i: 'crown', bg: '#1d1b22', fg: '#f2c94c', bd: '#f2c94c', o: '#e05a4f' },
  web: { t: 'STUDIO WEB', i: 'code', bg: '#0f1b2d', fg: '#7fd0ff', bd: '#4a8fe8' },
  ia: { t: 'LABO IA', i: 'chip', bg: '#1a1430', fg: '#c7b3ff', bd: '#8b6cf0', o: '#ff7ad9' },
  jeux: { t: 'JEUX', i: 'pad', bg: '#33b89a', fg: '#ffffff', bd: '#1d6e5b', o: '#1d1d1f' },
  design: { t: 'DESIGN', i: 'brush', bg: '#ffffff', fg: '#e85a9a', bd: 'rainbow', o: '#8a5a3b' },
  tests: { t: 'TESTS', i: 'bug', bg: '#f0a93c', fg: '#3b2a10', bd: 'stripes' },
  veille: { t: 'VEILLE', i: 'eye', bg: '#0f2a33', fg: '#7fe3ff', bd: '#3fbfdc' },
  finance: { t: 'FINANCE', i: 'euro', bg: '#1f3d22', fg: '#9be38f', bd: '#5bb85b' },
};
