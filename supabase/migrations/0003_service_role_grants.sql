-- Droits explicites de service_role sur les tables du QG.
-- En local, Supabase donne ces droits par défaut ; les projets hébergés récents ne le font plus
-- (service_role n'y avait que REFERENCES, TRIGGER, TRUNCATE). Sans eux, scripts/create-account.mjs
-- et les tests d'accès échouent avec « permission denied ». service_role ne sert que depuis le
-- terminal de Maxime : jamais dans Vercel ni dans GitHub. anon et authenticated ne changent pas.

grant select, insert, update, delete on
  public.accounts,
  public.agent_overrides,
  public.tool_connections,
  public.projects,
  public.missions,
  public.mission_secrets,
  public.mission_events
to service_role;

grant usage, select on sequence public.mission_events_id_seq to service_role;
