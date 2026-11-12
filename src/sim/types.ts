import type { AgentId } from '@/data/agents';
import type { Facing, RoomId } from '@/data/rooms';
import type { WorldFlags } from '@/engine/world';

/** Point de la grille, en cases. */
export type Pt = [x: number, y: number];

/** Où se trouve un agent pour le routage : sa salle et, à son poste, le point d'approche du siège. */
export interface Loc {
  room: RoomId;
  ap: Pt | null;
}

export type Pose = 'sit' | 'stand' | 'walk';
export type ActorState = 'desk' | 'walk' | 'stay' | 'away';
export type Hold = 'mug' | 'folder' | 'paper' | 'cam' | null;
export type CarState = 'parked' | 'out' | 'away' | 'in';

/** Ce que le rendu lit de chaque agent à chaque image. */
export interface AgentState {
  id: AgentId;
  x: number;
  y: number;
  dir: Facing;
  pose: Pose;
  state: ActorState;
  hidden: boolean;
  hold: Hold;
  /** Bulle au-dessus de la tête (émoji ou texte court), '' sans bulle. */
  bubble: string;
  /** Ce que fait l'agent, en français (« Au poste », « Prend un café »…). */
  activity: string;
  /** Couleur dont l'écran clignote (dossier reçu), null sinon. */
  flashColor: string | null;
  /** Fin du clignotement, en temps de simulation (secondes). */
  flashUntil: number;
  /** Extension : l'agent arrose une plante (gouttes d'eau au rendu). */
  watering?: boolean;
}

export interface OfficeEvent {
  at: Date;
  /** 'work' entre au Journal ; 'life' (pauses) seulement dans le fil de bulles. */
  kind: 'work' | 'life';
  text: string;
}

export interface CarView {
  /** Décalage de la Mégane le long de x, en cases (0 = garée). */
  dx: number;
  state: CarState;
}

export type OfficeWorld = WorldFlags & { car: CarView };

/** Source de la vie du bureau : simulée aujourd'hui, de vrais agents demain. */
export interface OfficeSource {
  /** Active les décisions (pauses, dossiers, rallyes). */
  start(): void;
  /** Coupe les décisions : les activités en cours se terminent et chacun rentre à son poste. */
  stop(): void;
  /** Avance de dt secondes (borné à 0,05 s). */
  step(dt: number): void;
  agents(): readonly AgentState[];
  world(): OfficeWorld;
  onEvent(cb: (e: OfficeEvent) => void): () => void;
}
