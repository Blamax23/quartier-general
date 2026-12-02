-- « Ordre only » : une directive de test. Le vrai tri part dans GitHub (l'agent de Maxime, Claude,
-- lit la directive et la classe), puis la mission s'arrête : jamais de file, de run dev ni de PR,
-- même pour une grosse demande. Compte rendu « Ordre reçu : voici ce que j'aurais fait ».
-- Si le tri échoue (repli « tri impossible » ou délai dépassé), la mission passe échouée.

alter table public.missions add column order_only boolean not null default false;

-- Création : nouvelle signature (l'ancienne, à 3 paramètres, rendrait l'appel ambigu).
drop function public.mission_create(text, text, boolean);

create function public.mission_create(p_project text, p_what text, p_urgent boolean, p_order_only boolean)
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
  insert into public.missions (created_by, author_agent, project_id, what, urgent, order_only)
  values (acc.user_id, acc.agent_id, p_project, btrim(p_what), coalesce(p_urgent, false), coalesce(p_order_only, false))
  returning missions.id into v_id;
  id := v_id;
  token := public._mission_new_token(v_id);
  return next;
end;
$$;

-- Le brief dit au runner (et à l'agent) qu'il s'agit d'un ordre-test.
create or replace function public.mission_brief(p_id uuid, p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions, pg_temp as $$
declare
  v jsonb;
begin
  perform public._mission_check(p_id, p_token);
  select jsonb_build_object(
    'what', m.what,
    'urgent', m.urgent,
    'order_only', m.order_only,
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

create or replace function public.mission_triage(
  p_id uuid, p_token text, p_size text, p_lead text, p_reason text, p_cahier text
) returns table (id uuid, token text)
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
#variable_conflict use_column
declare
  v_state text;
  v_repo text;
  v_order_only boolean;
  v_created timestamptz;
  v_lead_name text;
  v_size_label text;
  v_summary text;
begin
  perform public._mission_check(p_id, p_token);
  select m.state, p.repo, m.order_only, m.created_at into v_state, v_repo, v_order_only, v_created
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

  if v_order_only then
    -- Repli du runner (TRIAGE_FALLBACK : grosse + « tri impossible ») : la directive n'a pas été lue.
    if p_size = 'grosse' and p_reason = 'tri impossible' then
      update public.missions m
      set state = 'echouee', finished_at = now(),
          report_short = 'Ordre non reçu : l''agent de Maxime n''a pas pu lire la directive.',
          report = public._mission_report(
            'Ordre non reçu : l''agent de Maxime n''a pas pu lire la directive (ordre only).',
            'tri impossible', v_created),
          last_activity_at = now()
      where m.id = p_id;
      return;
    end if;
    select coalesce(o.name, case p_lead when 'lea' then 'Léa' when 'noah' then 'Noah' else 'Jules' end)
      into v_lead_name
    from (select 1) one left join public.agent_overrides o on o.agent_id = p_lead;
    v_size_label := case p_size
      when 'correction' then 'correction de bug'
      when 'petite' then 'petite fonctionnalité'
      else 'grosse fonctionnalité' end;
    v_summary := format(
      'Ordre reçu par l''agent de Maxime. Il l''aurait classée « %s » et confiée à %s. Aucun développement lancé (ordre only).',
      v_size_label, v_lead_name);
    update public.missions m
    set size = p_size, lead = p_lead, triage_reason = p_reason, cahier = p_cahier,
        state = 'terminee', finished_at = now(),
        report_short = left(format('Ordre reçu : %s, aurait été confiée à %s.', v_size_label, v_lead_name), 280),
        report = public._mission_report(v_summary, null, v_created),
        last_activity_at = now()
    where m.id = p_id;
    insert into public.mission_events (mission_id, agent_id, text)
    values (p_id, 'maxime', 'a bien reçu l''ordre (ordre only)');
    return;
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

-- Relance : un ordre-test échoué repart toujours au tri, jamais en file de développement.
create or replace function public.mission_retry(p_id uuid)
returns table (id uuid, token text, mode text)
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
#variable_conflict use_column
declare
  acc public.accounts%rowtype := public._mission_account();
  v_state text;
  v_size text;
  v_lead text;
  v_repo text;
  v_order_only boolean;
begin
  if acc.agent_id <> 'maxime' then
    raise exception 'Seul Maxime peut relancer.' using errcode = '42501';
  end if;
  select m.state, m.size, m.lead, p.repo, m.order_only into v_state, v_size, v_lead, v_repo, v_order_only
  from public.missions m join public.projects p on p.id = m.project_id
  where m.id = p_id
  for update of m;
  if not found then
    raise exception 'Mission inconnue.' using errcode = 'P0001';
  end if;
  if v_state <> 'echouee' then
    raise exception 'Seule une mission échouée peut être relancée.' using errcode = 'P0001';
  end if;
  -- Ordre-test, ou mission sans taille ou sans lead (défense en profondeur) : retour au tri.
  if v_order_only or v_size is null or v_lead is null then
    update public.missions m
    set state = 'demandee', started_at = null, finished_at = null, report = null, report_short = null,
        size = case when v_order_only then null else m.size end,
        lead = case when v_order_only then null else m.lead end,
        triage_reason = case when v_order_only then null else m.triage_reason end,
        cahier = case when v_order_only then null else m.cahier end,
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

-- Balayage : un ordre-test jamais trié échoue au lieu d'attendre Maxime.
create or replace function public.mission_sweep() returns void
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
begin
  update public.missions m
  set state = 'echouee', finished_at = now(), report_short = 'Échec : délai dépassé.',
      report = public._mission_report('Échec : délai dépassé.', 'délai dépassé', coalesce(m.started_at, m.created_at)),
      last_activity_at = now()
  where m.state = 'en_cours' and m.last_activity_at < now() - interval '60 minutes';

  update public.missions m
  set state = 'echouee', finished_at = now(),
      report_short = 'Ordre non reçu : délai dépassé.',
      report = public._mission_report('Ordre non reçu : délai dépassé (ordre only).', 'délai dépassé', m.created_at),
      last_activity_at = now()
  where m.state = 'demandee' and m.order_only and m.last_activity_at < now() - interval '30 minutes';

  update public.missions m
  set state = 'en_attente_maxime', size = 'grosse', triage_reason = 'tri impossible',
      lead = coalesce(m.lead, 'lea'), -- même repli que TRIAGE_FALLBACK du runner : un Go doit avoir un lead
      last_activity_at = now()
  where m.state = 'demandee' and not m.order_only and m.last_activity_at < now() - interval '30 minutes';
end;
$$;

-- Droits : la nouvelle mission_create part de zéro (Postgres donne EXECUTE à PUBLIC par défaut).
revoke execute on function public.mission_create(text, text, boolean, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.mission_create(text, text, boolean, boolean) to authenticated;
