import { z } from 'zod';

export type MissionState =
  | 'demandee'
  | 'question'
  | 'en_attente_maxime'
  | 'acceptee'
  | 'refusee'
  | 'en_cours'
  | 'terminee'
  | 'echouee';
export type MissionSize = 'correction' | 'petite' | 'grosse';
export type LeadId = 'lea' | 'noah' | 'jules';

export const STATE_LABEL: Record<MissionState, string> = {
  demandee: 'Demandée',
  question: 'Question',
  en_attente_maxime: 'Attend Maxime',
  acceptee: 'En file',
  refusee: 'Refusée',
  en_cours: 'En cours',
  terminee: 'Terminée',
  echouee: 'Échouée',
};

export const SIZE_LABEL: Record<MissionSize, string> = {
  correction: 'Correction de bug',
  petite: 'Petite fonctionnalité',
  grosse: 'Grosse fonctionnalité',
};

export const reportSchema = z.object({
  summary: z.string().max(2000),
  files: z.array(z.string().max(300)).max(100),
  to_verify: z.array(z.string().max(500)).max(50),
  failure: z.string().max(2000).optional(),
  duration_s: z.number().nonnegative(),
});
export type Report = z.infer<typeof reportSchema>;

/** Colonnes de `missions` lisibles par le client (jamais `mission_secrets`). */
export interface MissionRow {
  id: string;
  created_at: string;
  created_by: string | null;
  author_agent: string;
  project_id: string;
  what: string;
  urgent: boolean;
  /** Ordre-test : trié par l'agent de Maxime, jamais développé. */
  order_only: boolean;
  /** Questions déjà posées par l'agent CEO (3 au plus). */
  questions_count: number;
  state: MissionState;
  size: MissionSize | null;
  lead: LeadId | null;
  triage_reason: string | null;
  cahier: string | null;
  decided_by: string | null;
  decided_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  pr_number: number | null;
  pr_url: string | null;
  preview_url: string | null;
  report: Report | null;
  report_short: string | null;
  last_activity_at: string;
}

/** Message du fil de discussion d'une mission (fiche du CEO auteur). */
export interface MissionMessageRow {
  id: number;
  mission_id: string;
  at: string;
  sender: 'humain' | 'agent';
  /** CEO du fil : l'auteur de la demande (Maxime ou Adrien). */
  agent_id: string;
  text: string;
}

export interface MissionEventRow {
  id: number;
  mission_id: string;
  at: string;
  agent_id: string;
  text: string;
}

/** Projet sur lequel une mission peut porter (`repo` nul : pas encore de dépôt relié). */
export interface ProjectRow {
  id: string;
  name: string;
  repo: string | null;
  default_branch: string;
  /** Masqué par Maxime : plus de nouvelle mission, l'historique reste lisible. */
  hidden: boolean;
}
