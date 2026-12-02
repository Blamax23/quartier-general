'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { ActionResult } from './actionResult';
import { createDispatch } from '@/lib/github/dispatch';
import {
  cancelMissionCore, createMissionCore, decideMissionCore, replyMissionCore, kickMissionsCore, renameAgentCore, retryMissionCore, saveMyLookCore, saveProjectCore,
  setProjectHiddenCore, setToolConnectedCore,
} from './actionsCore';

export async function renameAgent(agentId: string, name: string): Promise<ActionResult> {
  return renameAgentCore(await createClient(), agentId, name);
}

export async function saveMyLook(look: unknown): Promise<ActionResult> {
  return saveMyLookCore(await createClient(), look);
}

export async function setToolConnected(toolId: string, connected: boolean): Promise<ActionResult> {
  return setToolConnectedCore(await createClient(), toolId, connected);
}

export async function createMission(projectId: string, what: string, urgent: boolean, orderOnly: boolean): Promise<ActionResult> {
  return createMissionCore(await createClient(), createDispatch(), projectId, what, urgent, orderOnly);
}

export async function decideMission(id: string, go: boolean): Promise<ActionResult> {
  return decideMissionCore(await createClient(), createDispatch(), id, go);
}

export async function retryMission(id: string): Promise<ActionResult> {
  return retryMissionCore(await createClient(), createDispatch(), id);
}

export async function replyMission(id: string, text: string): Promise<ActionResult> {
  return replyMissionCore(await createClient(), createDispatch(), id, text);
}

export async function cancelMission(id: string): Promise<ActionResult> {
  return cancelMissionCore(await createClient(), id);
}

export async function saveProject(id: string | null, name: string, repo: string, defaultBranch: string): Promise<ActionResult> {
  return saveProjectCore(await createClient(), id, name, repo, defaultBranch);
}

export async function setProjectHidden(id: string, hidden: boolean): Promise<ActionResult> {
  return setProjectHiddenCore(await createClient(), id, hidden);
}

export async function kickMissions(): Promise<ActionResult> {
  return kickMissionsCore(await createClient(), createDispatch());
}

export async function signOut(): Promise<void> {
  const db = await createClient();
  await db.auth.signOut();
  redirect('/login');
}
