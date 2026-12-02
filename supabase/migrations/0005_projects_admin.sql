-- Écran « Projets » : Maxime ajoute, modifie, masque ou réaffiche les projets depuis le QG.
-- Toute écriture passe par des RPC réservées au compte de Maxime (agent `maxime`).
-- Un projet n'est jamais supprimé (ses missions gardent leur historique) : il est masqué.

alter table public.projects add column hidden boolean not null default false;

create unique index projects_name_unique on public.projects (lower(name));
create unique index projects_repo_unique on public.projects (lower(repo)) where repo is not null;

-- Projets TypeScript de Maxime (l'application « QG » est à installer sur chaque dépôt).
insert into public.projects (id, name, repo, default_branch) values
  ('ar-eggs', 'AR-eggs', 'Blamax23/AR-eggs', 'main'),
  ('lincea', 'Lincea', 'Blamax23/Lincea', 'main'),
  ('quartier-general', 'Quartier Général', 'Blamax23/quartier-general', 'main'),
  ('pokecentre', 'PokéCentre', 'Blamax23/pokecentre', 'main'),
  ('wos-sneakers', 'WosSneakers', 'Blamax23/WosSneakers', 'main')
on conflict (id) do nothing;

/** Compte de Maxime, ou erreur 42501. */
create function public._project_admin() returns void
language plpgsql stable security definer set search_path = public, extensions, pg_temp as $$
declare
  acc public.accounts%rowtype := public._mission_account();
begin
  if acc.agent_id <> 'maxime' then
    raise exception 'Seul Maxime peut gérer les projets.' using errcode = '42501';
  end if;
end;
$$;

/**
 * Ajoute (p_id nul) ou modifie un projet ; renvoie son identifiant.
 * Dépôt « propriétaire/nom » ou vide (pas encore de dépôt) ; branche `main` par défaut.
 * Le dépôt ne change pas tant qu'une mission est en file ou en cours sur ce projet.
 */
create function public.project_save(p_id text, p_name text, p_repo text, p_default_branch text) returns text
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_repo text := nullif(btrim(coalesce(p_repo, '')), '');
  v_branch text := coalesce(nullif(btrim(coalesce(p_default_branch, '')), ''), 'main');
  v_old_repo text;
  v_base text;
  v_id text;
  n int := 1;
begin
  perform public._project_admin();
  if char_length(v_name) not between 1 and 60 then
    raise exception 'Le nom doit faire entre 1 et 60 caractères.' using errcode = 'P0001';
  end if;
  if v_repo is not null and (char_length(v_repo) > 140 or v_repo !~ '^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$') then
    raise exception 'Le dépôt doit avoir la forme propriétaire/nom (ex. Blamax23/ARWebsite).' using errcode = 'P0001';
  end if;
  if char_length(v_branch) > 100 or v_branch !~ '^[A-Za-z0-9._/-]+$' or v_branch like '-%' then
    raise exception 'Nom de branche invalide.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.projects p where lower(p.name) = lower(v_name) and p.id is distinct from p_id) then
    raise exception 'Un projet porte déjà ce nom.' using errcode = 'P0001';
  end if;
  if v_repo is not null and exists (
    select 1 from public.projects p where lower(p.repo) = lower(v_repo) and p.id is distinct from p_id
  ) then
    raise exception 'Ce dépôt est déjà relié à un autre projet.' using errcode = 'P0001';
  end if;

  if p_id is null then
    -- identifiant lisible tiré du nom (ASCII, minuscules, tirets), rendu unique par un suffixe
    v_base := left(btrim(regexp_replace(lower(translate(v_name,
      'àâäáãåçéèêëíìîïñóòôöõúùûüýÿÀÂÄÁÃÅÇÉÈÊËÍÌÎÏÑÓÒÔÖÕÚÙÛÜÝ',
      'aaaaaaceeeeiiiinooooouuuuyyaaaaaaceeeeiiiinooooouuuuy')), '[^a-z0-9]+', '-', 'g'), '-'), 40);
    if v_base = '' then v_base := 'projet'; end if;
    v_id := v_base;
    while exists (select 1 from public.projects p where p.id = v_id) loop
      n := n + 1;
      v_id := v_base || '-' || n;
    end loop;
    insert into public.projects (id, name, repo, default_branch) values (v_id, v_name, v_repo, v_branch);
    return v_id;
  end if;

  select p.repo into v_old_repo from public.projects p where p.id = p_id for update;
  if not found then
    raise exception 'Projet inconnu.' using errcode = 'P0001';
  end if;
  if v_old_repo is distinct from v_repo and exists (
    select 1 from public.missions m where m.project_id = p_id and m.state in ('acceptee', 'en_cours')
  ) then
    raise exception 'Une mission est en file ou en cours sur ce projet : change le dépôt après.' using errcode = 'P0001';
  end if;
  update public.projects p set name = v_name, repo = v_repo, default_branch = v_branch where p.id = p_id;
  return p_id;
end;
$$;

create function public.project_set_hidden(p_id text, p_hidden boolean) returns void
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
begin
  perform public._project_admin();
  update public.projects p set hidden = coalesce(p_hidden, false) where p.id = p_id;
  if not found then
    raise exception 'Projet inconnu.' using errcode = 'P0001';
  end if;
end;
$$;

-- Plus de nouvelle mission sur un projet masqué.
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
  id := v_id;
  token := public._mission_new_token(v_id);
  return next;
end;
$$;

-- Droits : rien par défaut (Postgres donne EXECUTE à PUBLIC), puis les comptes connectés ;
-- la règle « Maxime seulement » est vérifiée dans les fonctions.
revoke execute on function public._project_admin(), public.project_save(text, text, text, text),
  public.project_set_hidden(text, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.project_save(text, text, text, text), public.project_set_hidden(text, boolean)
  to authenticated;
