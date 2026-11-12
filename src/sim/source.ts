import { createSimulation, type Simulation, type SimulationOptions } from './simulation';
import type { AgentState } from './types';

export type { AgentState, CarState, CarView, OfficeEvent, OfficeSource, OfficeWorld } from './types';
export type { Simulation, SimulationOptions } from './simulation';

/**
 * Source de la vie du bureau utilisée par l'interface. Aujourd'hui la simulation ;
 * de vrais agents pourront la remplacer derrière la même interface OfficeSource.
 */
export function createOfficeSource(opts: SimulationOptions): Simulation {
  return createSimulation(opts);
}

/** Écran allumé : l'agent est assis à son poste (le clignotement est géré à part). */
export function isAtDesk(a: AgentState): boolean {
  return a.state === 'desk';
}

/** Couleur de clignotement de l'écran à l'instant t (temps de simulation), null sinon. */
export function flashAt(a: AgentState, t: number): string | null {
  return a.flashColor !== null && t < a.flashUntil ? a.flashColor : null;
}
