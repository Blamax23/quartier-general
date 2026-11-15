-- Missions réelles : projets, missions, secrets (jetons hachés), Journal, file par dépôt,
-- RPC des comptes connectés et du runner GitHub (anon + jeton de mission), balayage pg_cron.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_cron;

-- Tables.
create table public.projects (
  id text primary key,
  name text not null,
  repo text,
  default_branch text not null default 'main'
);

insert into public.projects (id, name, repo, default_branch) values
  ('adrille-rallye', 'Adrille Rallye', 'Blamax23/ARWebsite', 'main'),
  ('site-studio', 'Site du studio', null, 'main');

create table public.missions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  author_agent text not null,
  project_id text not null references public.projects (id),
  what text not null check (char_length(what) between 3 and 2000),
  urgent boolean not null default false,
  state text not null default 'demandee' check (
    state in ('demandee', 'en_attente_maxime', 'acceptee', 'refusee', 'en_cours', 'terminee', 'echouee')
  ),
  size text check (size is null or size in ('correction', 'petite', 'grosse')),
  lead text check (lead is null or lead in ('lea', 'noah', 'jules')),
  triage_reason text check (triage_reason is null or char_length(triage_reason) <= 500),
  cahier text check (cahier is null or char_length(cahier) <= 4000),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  pr_number int,
  pr_url text check (pr_url is null or pr_url ~ '^https://github\.com/'),
  preview_url text check (preview_url is null or preview_url ~ '^https://'),
  report jsonb check (report is null or char_length(report::text) <= 20000),
  report_short text check (report_short is null or char_length(report_short) <= 280),
  last_activity_at timestamptz not null default now()
);

create index missions_queue on public.missions (project_id, state, urgent desc, created_at);

-- Haché sha256 du jeton de mission ; jamais lisible par anon / authenticated.
create table public.mission_secrets (
  mission_id uuid primary key references public.missions (id) on delete cascade,
  token_hash bytea not null
);

create table public.mission_events (
  id bigserial primary key,
  mission_id uuid not null references public.missions (id) on delete cascade,
  at timestamptz not null default now(),
  agent_id text not null,
  text text not null check (char_length(text) between 1 and 200)
);

create index mission_events_mission on public.mission_events (mission_id, at);

-- Règles d'accès : lecture seule pour les comptes connectés, toute écriture passe par les RPC.
alter table public.projects enable row level security;
alter table public.missions enable row level security;
alter table public.mission_secrets enable row level security;
alter table public.mission_events enable row level security;

revoke all on public.projects, public.missions, public.mission_secrets, public.mission_events from anon;
revoke all on public.projects, public.missions, public.mission_secrets, public.mission_events from authenticated;
revoke all on sequence public.mission_events_id_seq from anon, authenticated;
grant select on public.projects, public.missions, public.mission_events to authenticated;

create policy projects_read on public.projects
  for select to authenticated using (true);
create policy missions_read on public.missions
  for select to authenticated using (true);
create policy mission_events_read on public.mission_events
  for select to authenticated using (true);
-- mission_secrets : aucune règle, donc aucune ligne visible hors service_role.

-- Fonctions internes.

/** Compte de l'utilisateur connecté, ou erreur 42501. */
create function public._mission_account() returns public.accounts
language plpgsql stable security definer set search_path = public, extensions, pg_temp as $$
declare
  acc public.accounts%rowtype;
begin
  select * into acc from public.accounts a where a.user_id = auth.uid();
  if not found then
    raise exception 'compte inconnu' using errcode = '42501';
  end if;
  return acc;
end;
$$;

/** Nouveau jeton (32 octets aléatoires, hex) : seul son haché est conservé, l'ancien est remplacé. */
create function public._mission_new_token(p_id uuid) returns text
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
declare
  v_token text := encode(gen_random_bytes(32), 'hex');
begin
  insert into public.mission_secrets (mission_id, token_hash)
  values (p_id, digest(convert_to(v_token, 'UTF8'), 'sha256'))
  on conflict (mission_id) do update set token_hash = excluded.token_hash;
  return v_token;
end;
$$;

/** Vérifie le jeton de mission contre son haché ; erreur 42501 sinon. */
create function public._mission_check(p_id uuid, p_token text) returns void
language plpgsql stable security definer set search_path = public, extensions, pg_temp as $$
begin
  if p_id is null or p_token is null or not exists (
    select 1 from public.mission_secrets s
    where s.mission_id = p_id and s.token_hash = digest(convert_to(p_token, 'UTF8'), 'sha256')
  ) then
    raise exception 'jeton de mission invalide' using errcode = '42501';
  end if;
end;
$$;

/**
 * Prise en file : si aucune mission en_cours sur ce dépôt, prend la acceptee la plus urgente
 * puis la plus ancienne, la passe en_cours et renvoie son nouveau jeton en clair (0 ou 1 ligne).
 */
create function public._mission_claim(p_repo text) returns table (id uuid, token text)
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
#variable_conflict use_column
declare
  v_id uuid;
begin
  if p_repo is null then
    return;
  end if;
  -- Un verrou par dépôt sérialise les prises concurrentes (une seule mission en_cours par dépôt).
  perform pg_advisory_xact_lock(hashtext('qg-missions:' || p_repo));
  if exists (
    select 1 from public.missions m join public.projects p on p.id = m.project_id
    where p.repo = p_repo and m.state = 'en_cours'
  ) then
    return;
  end if;
  select m.id into v_id
  from public.missions m join public.projects p on p.id = m.project_id
  where p.repo = p_repo and m.state = 'acceptee'
  order by m.urgent desc, m.created_at asc, m.id asc
  limit 1
  -- Pas de « skip locked » : le verrou consultatif sérialise déjà les preneurs, et sauter une ligne
  -- verrouillée pourrait faire passer une mission moins urgente avant la plus urgente.
  for update of m;
  if v_id is null then
    return;
  end if;
  update public.missions m
  set state = 'en_cours', started_at = now(), last_activity_at = now()
  where m.id = v_id;
  id := v_id;
  token := public._mission_new_token(v_id);
  return next;
end;
$$;

/** Compte rendu minimal (même forme que reportSchema côté QG). */
create function public._mission_report(p_summary text, p_failure text, p_since timestamptz) returns jsonb
language sql stable set search_path = public, extensions, pg_temp as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'summary', p_summary,
    'files', '[]'::jsonb,
    'to_verify', '[]'::jsonb,
    'failure', p_failure,
    'duration_s', greatest(0, floor(extract(epoch from now() - coalesce(p_since, now()))))::int
  ));
$$;

-- RPC des comptes connectés.

create function public.mission_create(p_project text, p_what text, p_urgent boolean)
returns table (id uuid, token text)
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
#variable_conflict use_column
declare
  acc public.accounts%rowtype := public._mission_account();
  v_id uuid;
begin
  if not exists (select 1 from public.projects p where p.id = p_project) then
    raise exception 'Projet inconnu.' using errcode = 'P0001';
  end if;
  if p_what is null or char_length(btrim(p_what)) not between 3 and 2000 then
    raise exception 'La demande doit faire entre 3 et 2000 caractères.' using errcode = 'P0001';
  end if;
  insert into public.missions (created_by, author_agent, project_id, what, urgent)
  values (acc.user_id, acc.agent_id, p_project, btrim(p_what), coalesce(p_urgent, false))
  returning missions.id into v_id;
  id := v_id;
  token := public._mission_new_token(v_id);
  return next;
end;
$$;

create function public.mission_decide(p_id uuid, p_go boolean)
returns table (id uuid, token text)
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
#variable_conflict use_column
declare
  acc public.accounts%rowtype := public._mission_account();
  v_state text;
  v_repo text;
  v_created timestamptz;
begin
  if acc.agent_id <> 'maxime' then
    raise exception 'Seul Maxime peut répondre.' using errcode = '42501';
  end if;
  -- Verrou de ligne : deux « Go » simultanés ne font qu'une transition.
  select m.state, p.repo, m.created_at into v_state, v_repo, v_created
  from public.missions m join public.projects p on p.id = m.project_id
  where m.id = p_id
  for update of m;
  if not found then
    raise exception 'Mission inconnue.' using errcode = 'P0001';
  end if;
  if v_state <> 'en_attente_maxime' then
    raise exception 'Cette mission n''attend plus de réponse.' using errcode = 'P0001';
  end if;
  if coalesce(p_go, false) then
    if v_repo is null then
      raise exception 'Relie d''abord un dépôt à ce projet.' using errcode = 'P0001';
    end if;
    update public.missions m
    set state = 'acceptee', decided_by = acc.user_id, decided_at = now(), last_activity_at = now()
    where m.id = p_id;
    return query select c.id, c.token from public._mission_claim(v_repo) c;
  else
    update public.missions m
    set state = 'refusee', decided_by = acc.user_id, decided_at = now(), finished_at = now(),
        report_short = 'Refusée par Maxime.',
        report = public._mission_report('Refusée par Maxime.', null, v_created),
        last_activity_at = now()
    where m.id = p_id;
  end if;
end;
$$;

-- Relance : une mission jamais triée (size ou lead nul) repart au tri (mode 'triage', jeton tourné) ;
-- sinon elle repasse acceptee et la file du dépôt est relancée (mode 'dev').
create function public.mission_retry(p_id uuid)
returns table (id uuid, token text, mode text)
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
#variable_conflict use_column
declare
  acc public.accounts%rowtype := public._mission_account();
  v_state text;
  v_size text;
  v_lead text;
  v_repo text;
begin
  if acc.agent_id <> 'maxime' then
    raise exception 'Seul Maxime peut relancer.' using errcode = '42501';
  end if;
  select m.state, m.size, m.lead, p.repo into v_state, v_size, v_lead, v_repo
  from public.missions m join public.projects p on p.id = m.project_id
  where m.id = p_id
  for update of m;
  if not found then
    raise exception 'Mission inconnue.' using errcode = 'P0001';
  end if;
  if v_state <> 'echouee' then
    raise exception 'Seule une mission échouée peut être relancée.' using errcode = 'P0001';
  end if;
  -- Sans taille ou sans lead (défense en profondeur), la mission repart au tri.
  if v_size is null or v_lead is null then
    update public.missions m
    set state = 'demandee', started_at = null, finished_at = null, report = null, report_short = null,
        last_activity_at = now()
    where m.id = p_id;
    id := p_id;
    token := public._mission_new_token(p_id);
    mode := 'triage';
    return next;
    return;
  end if;
  -- Les champs de PR (pr_number, pr_url, preview_url) sont gardés exprès : la relance peut réutiliser la PR.
  -- Sans dépôt, une mission acceptee resterait en file pour toujours.
  if v_repo is null then
    raise exception 'Relie d''abord un dépôt à ce projet.' using errcode = 'P0001';
  end if;
  update public.missions m
  set state = 'acceptee', started_at = null, finished_at = null, report = null, report_short = null,
      last_activity_at = now()
  where m.id = p_id;
  return query select c.id, c.token, 'dev'::text from public._mission_claim(v_repo) c;
end;
$$;

create function public.mission_kick()
returns table (id uuid, token text)
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
#variable_conflict use_column
declare
  v_repo text;
begin
  perform public._mission_account();
  for v_repo in select distinct p.repo from public.projects p where p.repo is not null order by p.repo loop
    return query select c.id, c.token from public._mission_claim(v_repo) c;
  end loop;
end;
$$;

create function public.mission_dispatch_failed(p_id uuid) returns void
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
declare
  acc public.accounts%rowtype := public._mission_account();
  v_state text;
  v_by uuid;
  v_created timestamptz;
begin
  select m.state, m.created_by, m.created_at into v_state, v_by, v_created
  from public.missions m where m.id = p_id for update;
  if not found then
    raise exception 'Mission inconnue.' using errcode = 'P0001';
  end if;
  if acc.agent_id <> 'maxime' and v_by is distinct from acc.user_id then
    raise exception 'Seuls l''auteur et Maxime peuvent signaler cet échec.' using errcode = '42501';
  end if;
  if v_state not in ('demandee', 'en_cours') then
    raise exception 'Cette mission n''est pas en train de démarrer.' using errcode = 'P0001';
  end if;
  update public.missions m
  set state = 'echouee', finished_at = now(), report_short = 'Déclenchement impossible.',
      report = public._mission_report('Déclenchement impossible.', 'déclenchement impossible', v_created),
      last_activity_at = now()
  where m.id = p_id;
end;
$$;

-- RPC du runner (anon + jeton de mission).

create function public.mission_brief(p_id uuid, p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions, pg_temp as $$
declare
  v jsonb;
begin
  perform public._mission_check(p_id, p_token);
  select jsonb_build_object(
    'what', m.what,
    'urgent', m.urgent,
    'state', m.state,
    'author_agent', m.author_agent,
    'project', jsonb_build_object('id', p.id, 'name', p.name, 'repo', p.repo, 'default_branch', p.default_branch),
    'size', m.size,
    'lead', m.lead,
    'cahier', m.cahier,
    'triage_reason', m.triage_reason
  ) into v
  from public.missions m join public.projects p on p.id = m.project_id
  where m.id = p_id;
  return v;
end;
$$;

create function public.mission_event(p_id uuid, p_token text, p_agent text, p_text text) returns void
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
declare
  v_state text;
begin
  perform public._mission_check(p_id, p_token);
  select m.state into v_state from public.missions m where m.id = p_id;
  if v_state not in ('demandee', 'en_cours') then
    raise exception 'Cette mission n''accepte plus d''événements.' using errcode = 'P0001';
  end if;
  if p_agent is null or not exists (select 1 from public.agent_overrides o where o.agent_id = p_agent) then
    raise exception 'Agent inconnu.' using errcode = 'P0001';
  end if;
  if p_text is null or char_length(p_text) not between 1 and 200 then
    raise exception 'Le texte de l''événement doit faire entre 1 et 200 caractères.' using errcode = 'P0001';
  end if;
  insert into public.mission_events (mission_id, agent_id, text) values (p_id, p_agent, p_text);
  update public.missions m set last_activity_at = now() where m.id = p_id;
end;
$$;

create function public.mission_triage(
  p_id uuid, p_token text, p_size text, p_lead text, p_reason text, p_cahier text
) returns table (id uuid, token text)
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
#variable_conflict use_column
declare
  v_state text;
  v_repo text;
begin
  perform public._mission_check(p_id, p_token);
  select m.state, p.repo into v_state, v_repo
  from public.missions m join public.projects p on p.id = m.project_id
  where m.id = p_id
  for update of m;
  if v_state <> 'demandee' then
    raise exception 'Cette mission a déjà été triée.' using errcode = 'P0001';
  end if;
  if p_size is null or p_size not in ('correction', 'petite', 'grosse') then
    raise exception 'Taille inconnue.' using errcode = 'P0001';
  end if;
  if p_lead is null or p_lead not in ('lea', 'noah', 'jules') then
    raise exception 'Lead inconnu.' using errcode = 'P0001';
  end if;
  if char_length(p_reason) > 500 then
    raise exception 'La raison du tri dépasse 500 caractères.' using errcode = 'P0001';
  end if;
  if char_length(p_cahier) > 4000 then
    raise exception 'Le cahier des charges dépasse 4000 caractères.' using errcode = 'P0001';
  end if;
  update public.missions m
  set size = p_size, lead = p_lead, triage_reason = p_reason, cahier = p_cahier,
      state = case when p_size = 'grosse' or v_repo is null then 'en_attente_maxime' else 'acceptee' end,
      last_activity_at = now()
  where m.id = p_id;
  if p_size <> 'grosse' and v_repo is not null then
    return query select c.id, c.token from public._mission_claim(v_repo) c;
  end if;
end;
$$;

create function public.mission_finish(
  p_id uuid, p_token text, p_ok boolean, p_report jsonb, p_short text,
  p_pr_number int, p_pr_url text, p_preview_url text
) returns table (id uuid, token text)
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
#variable_conflict use_column
declare
  v_state text;
  v_repo text;
begin
  perform public._mission_check(p_id, p_token);
  select m.state, p.repo into v_state, v_repo
  from public.missions m join public.projects p on p.id = m.project_id
  where m.id = p_id
  for update of m;
  if v_state <> 'en_cours' then
    raise exception 'Cette mission n''est pas en cours.' using errcode = 'P0001';
  end if;
  if p_pr_url is not null and p_pr_url !~ '^https://github\.com/' then
    raise exception 'Le lien de la PR doit commencer par https://github.com/.' using errcode = 'P0001';
  end if;
  if p_preview_url is not null and p_preview_url !~ '^https://' then
    raise exception 'Le lien d''aperçu doit commencer par https://.' using errcode = 'P0001';
  end if;
  if char_length(p_report::text) > 20000 then
    raise exception 'Le compte rendu dépasse 20000 caractères.' using errcode = 'P0001';
  end if;
  update public.missions m
  set state = case when coalesce(p_ok, false) then 'terminee' else 'echouee' end,
      finished_at = now(), report = p_report, report_short = left(p_short, 280),
      pr_number = p_pr_number, pr_url = p_pr_url, preview_url = p_preview_url,
      last_activity_at = now()
  where m.id = p_id;
  return query select c.id, c.token from public._mission_claim(v_repo) c;
end;
$$;

-- Balayage : une mission ne reste jamais bloquée.
create function public.mission_sweep() returns void
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
begin
  update public.missions m
  set state = 'echouee', finished_at = now(), report_short = 'Échec : délai dépassé.',
      report = public._mission_report('Échec : délai dépassé.', 'délai dépassé', coalesce(m.started_at, m.created_at)),
      last_activity_at = now()
  where m.state = 'en_cours' and m.last_activity_at < now() - interval '60 minutes';

  update public.missions m
  set state = 'en_attente_maxime', size = 'grosse', triage_reason = 'tri impossible',
      lead = coalesce(m.lead, 'lea'), -- même repli que TRIAGE_FALLBACK du runner : un Go doit avoir un lead
      last_activity_at = now()
  where m.state = 'demandee' and m.last_activity_at < now() - interval '30 minutes';
end;
$$;

-- Droits d'exécution : rien par défaut, puis uniquement les rôles prévus.
revoke execute on function
  public._mission_account(),
  public._mission_new_token(uuid),
  public._mission_check(uuid, text),
  public._mission_claim(text),
  public._mission_report(text, text, timestamptz),
  public.mission_create(text, text, boolean),
  public.mission_decide(uuid, boolean),
  public.mission_retry(uuid),
  public.mission_kick(),
  public.mission_dispatch_failed(uuid),
  public.mission_brief(uuid, text),
  public.mission_event(uuid, text, text, text),
  public.mission_triage(uuid, text, text, text, text, text),
  public.mission_finish(uuid, text, boolean, jsonb, text, int, text, text),
  public.mission_sweep()
from public, anon, authenticated, service_role;

grant execute on function
  public.mission_create(text, text, boolean),
  public.mission_decide(uuid, boolean),
  public.mission_retry(uuid),
  public.mission_kick(),
  public.mission_dispatch_failed(uuid)
to authenticated;

grant execute on function
  public.mission_brief(uuid, text),
  public.mission_event(uuid, text, text, text),
  public.mission_triage(uuid, text, text, text, text, text),
  public.mission_finish(uuid, text, boolean, jsonb, text, int, text, text)
to anon;

grant execute on function public.mission_sweep() to service_role;

-- Temps réel.
alter publication supabase_realtime add table public.missions, public.mission_events;

-- Tâche planifiée : balayage toutes les 15 minutes (cron.schedule remplace une tâche du même nom).
select cron.schedule('qg-missions-sweep', '*/15 * * * *', 'select public.mission_sweep()');
