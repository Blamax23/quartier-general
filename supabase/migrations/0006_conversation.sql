-- Discussion sur la fiche des CEO : chaque demande devient un fil de messages entre son auteur
-- (Maxime ou Adrien) et son agent CEO. L'agent répond par une question très courte (≤ 120
-- caractères, 3 au plus par demande) ou par un message court (≤ 160), puis lance la mission.
-- Les étapes suivantes (go, départ, PR, échec…) ajoutent un message automatique d'une ligne.
-- Seuls l'auteur et Maxime lisent un fil.

-- État « question » : l'agent attend la réponse de l'auteur.
alter table public.missions drop constraint missions_state_check;
alter table public.missions add constraint missions_state_check check (
  state in ('demandee', 'question', 'en_attente_maxime', 'acceptee', 'refusee', 'en_cours', 'terminee', 'echouee')
);
alter table public.missions add column questions_count int not null default 0;

create table public.mission_messages (
  id bigserial primary key,
  mission_id uuid not null references public.missions (id) on delete cascade,
  at timestamptz not null default now(),
  sender text not null check (sender in ('humain', 'agent')),
  -- CEO du fil : l'auteur pour « humain », l'agent qui parle pour « agent » (le même agent CEO)
  agent_id text not null,
  text text not null,
  check (char_length(text) between 1 and case when sender = 'humain' then 2000 else 280 end)
);

create index mission_messages_mission on public.mission_messages (mission_id, id);

alter table public.mission_messages enable row level security;
revoke all on public.mission_messages from anon, authenticated;
revoke all on sequence public.mission_messages_id_seq from anon, authenticated;
grant select on public.mission_messages to authenticated;
grant select, insert, update, delete on public.mission_messages to service_role;
grant usage, select on sequence public.mission_messages_id_seq to service_role;

create policy mission_messages_read on public.mission_messages
  for select to authenticated using (
    exists (
      select 1 from public.missions m
      where m.id = mission_id
        and (m.created_by = auth.uid()
          or exists (select 1 from public.accounts a where a.user_id = auth.uid() and a.agent_id = 'maxime'))
    )
  );

alter publication supabase_realtime add table public.mission_messages;

-- Fonctions internes.

/** Prénom affiché d'un lead (renommable), ou son prénom par défaut. */
create function public._lead_name(p_lead text) returns text
language sql stable security definer set search_path = public, extensions, pg_temp as $$
  select coalesce(
    (select o.name from public.agent_overrides o where o.agent_id = p_lead),
    case p_lead when 'lea' then 'Léa' when 'noah' then 'Noah' when 'jules' then 'Jules' else p_lead end
  );
$$;

/** L'agent CEO du fil (celui de l'auteur) écrit une ligne ; vide = rien. */
create function public._mission_say(p_id uuid, p_text text) returns void
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
declare
  v_text text := left(btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g')), 280);
begin
  if v_text = '' then
    return;
  end if;
  insert into public.mission_messages (mission_id, sender, agent_id, text)
  select p_id, 'agent', m.author_agent, v_text from public.missions m where m.id = p_id;
end;
$$;

/**
 * Message automatique à chaque changement d'état. Une RPC qui a déjà écrit le sien marque la
 * transition (`qg.said` = « id:état ») pour ne pas doubler la ligne.
 */
create function public._mission_status_message() returns trigger
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_text text;
begin
  if current_setting('qg.said', true) = new.id::text || ':' || new.state then
    return new;
  end if;
  v_text := case new.state
    when 'acceptee' then case old.state
      when 'en_attente_maxime' then 'Maxime a validé : c''est en file.'
      when 'echouee' then 'Je relance.'
      else null end
    when 'en_cours' then format('C''est parti : %s s''en occupe.', public._lead_name(new.lead))
    when 'terminee' then case
      when new.order_only then null
      when new.pr_number is not null then format('Terminé : PR #%s ouverte.', new.pr_number)
      else 'Terminé.' end
    when 'echouee' then 'Échec : ' || coalesce(new.report ->> 'failure', new.report_short, 'raison inconnue') || '.'
    when 'refusee' then coalesce(new.report_short, 'Refusée.')
    when 'en_attente_maxime' then 'Je n''ai pas pu trier : Maxime tranchera.'
    when 'demandee' then 'Je relance le tri.'
    else null
  end;
  if v_text is not null then
    perform public._mission_say(new.id, left(v_text, 160));
  end if;
  return new;
end;
$$;

create trigger missions_status_message
  after update of state on public.missions
  for each row when (old.state is distinct from new.state)
  execute function public._mission_status_message();

-- Création : le texte de la demande est le premier message du fil.
create or replace function public.mission_create(p_project text, p_what text, p_urgent boolean, p_order_only boolean)
returns table (id uuid, token text)
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
#variable_conflict use_column
declare
  acc public.accounts%rowtype := public._mission_account();
  v_id uuid;
begin
  if not exists (select 1 from public.projects p where p.id = p_project and not p.hidden) then
    raise exception 'Projet inconnu.' using errcode = 'P0001';
  end if;
  if p_what is null or char_length(btrim(p_what)) not between 3 and 2000 then
    raise exception 'La demande doit faire entre 3 et 2000 caractères.' using errcode = 'P0001';
  end if;
  insert into public.missions (created_by, author_agent, project_id, what, urgent, order_only)
  values (acc.user_id, acc.agent_id, p_project, btrim(p_what), coalesce(p_urgent, false), coalesce(p_order_only, false))
  returning missions.id into v_id;
  insert into public.mission_messages (mission_id, sender, agent_id, text)
  values (v_id, 'humain', acc.agent_id, btrim(p_what));
  id := v_id;
  token := public._mission_new_token(v_id);
  return next;
end;
$$;

-- Le brief contient toute la conversation et le nombre de questions encore permises.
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
    'triage_reason', m.triage_reason,
    'questions_left', greatest(0, 3 - m.questions_count),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object('from', mm.sender, 'text', mm.text) order by mm.id)
      from public.mission_messages mm where mm.mission_id = m.id
    ), '[]'::jsonb)
  ) into v
  from public.missions m join public.projects p on p.id = m.project_id
  where m.id = p_id;
  return v;
end;
$$;

-- L'agent pose une question très courte : la mission attend la réponse de l'auteur.
create function public.mission_ask(p_id uuid, p_token text, p_question text) returns void
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
declare
  v_state text;
  v_count int;
  v_q text := left(btrim(regexp_replace(coalesce(p_question, ''), '\s+', ' ', 'g')), 120);
begin
  perform public._mission_check(p_id, p_token);
  select m.state, m.questions_count into v_state, v_count from public.missions m where m.id = p_id for update;
  if v_state <> 'demandee' then
    raise exception 'Cette mission a déjà été triée.' using errcode = 'P0001';
  end if;
  if v_count >= 3 then
    raise exception 'Plus de question possible : il faut trier.' using errcode = 'P0001';
  end if;
  if v_q = '' then
    raise exception 'Question vide.' using errcode = 'P0001';
  end if;
  perform public._mission_say(p_id, v_q);
  perform set_config('qg.said', p_id::text || ':question', true);
  update public.missions m
  set state = 'question', questions_count = m.questions_count + 1, last_activity_at = now()
  where m.id = p_id;
end;
$$;

-- L'auteur répond à la question : la mission repart au tri (nouveau jeton).
create function public.mission_reply(p_id uuid, p_text text)
returns table (id uuid, token text)
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
#variable_conflict use_column
declare
  acc public.accounts%rowtype := public._mission_account();
  v_state text;
  v_by uuid;
begin
  select m.state, m.created_by into v_state, v_by from public.missions m where m.id = p_id for update;
  if not found then
    raise exception 'Mission inconnue.' using errcode = 'P0001';
  end if;
  if v_by is distinct from acc.user_id then
    raise exception 'Seul l''auteur peut répondre.' using errcode = '42501';
  end if;
  if v_state <> 'question' then
    raise exception 'Aucune question en attente.' using errcode = 'P0001';
  end if;
  if p_text is null or char_length(btrim(p_text)) not between 1 and 2000 then
    raise exception 'La réponse doit faire entre 1 et 2000 caractères.' using errcode = 'P0001';
  end if;
  insert into public.mission_messages (mission_id, sender, agent_id, text)
  values (p_id, 'humain', acc.agent_id, btrim(p_text));
  perform set_config('qg.said', p_id::text || ':demandee', true);
  update public.missions m set state = 'demandee', last_activity_at = now() where m.id = p_id;
  id := p_id;
  token := public._mission_new_token(p_id);
  return next;
end;
$$;

-- L'auteur (ou Maxime) annule une demande qui attend une réponse.
create function public.mission_cancel(p_id uuid) returns void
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
    raise exception 'Seuls l''auteur et Maxime peuvent annuler.' using errcode = '42501';
  end if;
  if v_state <> 'question' then
    raise exception 'Seule une demande qui attend une réponse peut être annulée.' using errcode = 'P0001';
  end if;
  update public.missions m
  set state = 'refusee', finished_at = now(), report_short = 'Annulée.',
      report = public._mission_report('Annulée.', null, v_created), last_activity_at = now()
  where m.id = p_id;
end;
$$;

-- Tri : même logique que 0004, plus le message court de l'agent dans le fil.
drop function public.mission_triage(uuid, text, text, text, text, text);

create function public.mission_triage(
  p_id uuid, p_token text, p_size text, p_lead text, p_reason text, p_cahier text, p_message text default null
) returns table (id uuid, token text)
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
#variable_conflict use_column
declare
  v_state text;
  v_repo text;
  v_order_only boolean;
  v_author text;
  v_created timestamptz;
  v_lead_name text;
  v_size_label text;
  v_summary text;
  v_msg text := nullif(left(btrim(regexp_replace(coalesce(p_message, ''), '\s+', ' ', 'g')), 160), '');
  v_fallback boolean := p_size = 'grosse' and p_reason = 'tri impossible';
begin
  perform public._mission_check(p_id, p_token);
  select m.state, p.repo, m.order_only, m.author_agent, m.created_at
    into v_state, v_repo, v_order_only, v_author, v_created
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
  v_lead_name := public._lead_name(p_lead);
  v_size_label := case p_size
    when 'correction' then 'correction de bug'
    when 'petite' then 'petite fonctionnalité'
    else 'grosse fonctionnalité' end;

  if v_order_only then
    -- Repli du runner (TRIAGE_FALLBACK) : la directive n'a pas été lue (le déclencheur écrit l'échec).
    if v_fallback then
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
    v_summary := format(
      'Ordre reçu par l''agent de Maxime. Il l''aurait classée « %s » et confiée à %s. Aucun développement lancé (ordre only).',
      v_size_label, v_lead_name);
    perform public._mission_say(p_id, coalesce(v_msg, format('Ordre reçu : %s pour %s.', v_size_label, v_lead_name)));
    perform set_config('qg.said', p_id::text || ':terminee', true);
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

  if p_size = 'grosse' or v_repo is null then
    perform public._mission_say(p_id, v_msg);
    perform public._mission_say(p_id, case
      when v_fallback then 'Je n''ai pas pu trier : Maxime tranchera.'
      when v_author = 'maxime' then 'À toi de valider : Go ou Refuser dans Missions.'
      else 'Je demande l''accord de Maxime.' end);
    perform set_config('qg.said', p_id::text || ':en_attente_maxime', true);
  else
    perform public._mission_say(p_id, coalesce(v_msg, format('Compris, je confie à %s.', v_lead_name)));
    perform set_config('qg.said', p_id::text || ':acceptee', true);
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

-- Droits : rien par défaut, puis les rôles prévus.
revoke execute on function
  public._lead_name(text),
  public._mission_say(uuid, text),
  public._mission_status_message(),
  public.mission_ask(uuid, text, text),
  public.mission_reply(uuid, text),
  public.mission_cancel(uuid),
  public.mission_triage(uuid, text, text, text, text, text, text)
from public, anon, authenticated, service_role;

grant execute on function public.mission_reply(uuid, text), public.mission_cancel(uuid) to authenticated;
grant execute on function public.mission_ask(uuid, text, text), public.mission_triage(uuid, text, text, text, text, text, text) to anon;
