export type Size = 'correction' | 'petite' | 'grosse';
export type Lead = 'lea' | 'noah' | 'jules';

export interface Classification {
  size: Size;
  lead: Lead;
  reason: string;
  cahier: string;
  /** Message court pour l'auteur (≤ 160), facultatif. */
  message?: string;
}

/** Question très courte (≤ 120) : la mission attendra la réponse de l'auteur. */
export interface Question {
  question: string;
}

export type Triage = Classification | Question;

export interface RunnerReport {
  summary: string;
  files: string[];
  to_verify: string[];
  failure?: string;
  duration_s: number;
}

export interface RunnerFs {
  readFileSync(path: string, encoding: 'utf8'): string;
  writeFileSync(path: string, data: string, options?: { mode?: number }): void;
  appendFileSync(path: string, data: string): void;
}

export interface RunDeps {
  env: Record<string, string | undefined>;
  fetchFn: typeof fetch;
  fs: RunnerFs;
  execFile: (file: string, args: string[]) => Promise<unknown>;
  log: (line: string) => void;
  now: () => number;
}

export interface FinishArgs {
  p_id: string;
  p_token: string;
  p_ok: boolean;
  p_report: RunnerReport;
  p_short: string;
  p_pr_number: number | null;
  p_pr_url: string | null;
  p_preview_url: string | null;
}

export declare const SIZES: Size[];
export declare const LEADS: Lead[];
export declare const LIMITS: Record<string, number>;
export declare function truncate(value: unknown, max: number): string;
export declare function rpc(
  env: Record<string, string | undefined>,
  fn: string,
  args: Record<string, unknown>,
  fetchFn?: typeof fetch,
): Promise<unknown>;
export declare function parseTriage(text: string): Triage;
export declare function branchName(lead: string, what: string, missionId: string): string;
export declare function pgJsonLength(value: unknown): number;
export declare function readReport(
  path: string,
  startedAt: number,
  fs: Pick<RunnerFs, 'readFileSync'>,
  now?: () => number,
): { report: RunnerReport; short: string; missing: boolean };
export declare function finishArgs(
  id: string,
  token: string,
  input: {
    ok: boolean;
    prNumber?: string;
    prUrl?: string;
    previewUrl?: string;
    report: RunnerReport;
    short: string;
  },
): FinishArgs;
export declare function eventArgs(
  id: string,
  token: string,
  agent: string,
  text: string,
): { p_id: string; p_token: string; p_agent: string; p_text: string };
export declare function patchPaths(text: string): string[];
export declare function patchTouchesGithub(text: string): boolean;
export declare function checkPatch(text: string): string | null;
export declare function prBody(input: { brief: unknown; report: unknown; now: number }): string;
export declare function run(argv: string[], deps: RunDeps): Promise<number>;

export type ConnectorAgent = 'maxime' | 'lea' | 'noah' | 'jules';
export declare const CONNECTOR_AGENTS: ConnectorAgent[];

export interface Connector {
  tool: string;
  secret: string;
  access: 'lecture' | 'ecriture';
  agents: ConnectorAgent[];
  server:
    | { type: 'stdio'; command: string; args?: string[]; env?: Record<string, string> }
    | { type: 'http'; url: string; headers?: Record<string, string> };
}

export declare function parseConnectors(json: unknown): { connectors: Connector[]; invalid: string[] };
export declare function planConnectors(
  connectors: Connector[],
  agent: string,
  job: string,
  env: Record<string, string | undefined>,
): { servers: Record<string, unknown>; tools: string[]; seen: string[]; missing: string[] };
