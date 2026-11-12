-- Quartier Général : tables, règles d'accès (RLS), données initiales, temps réel.

create table public.accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null,
  wing text not null check (wing in ('video', 'dev')),
  agent_id text not null unique
);

create table public.agent_overrides (
  agent_id text primary key,
  wing text not null check (wing in ('video', 'dev')),
  name text check (name is null or char_length(name) between 1 and 16),
  look jsonb,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

create unique index agent_overrides_name_unique
  on public.agent_overrides (lower(name)) where name is not null;

create table public.tool_connections (
  tool_id text primary key,
  connected boolean not null default false,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Données initiales : les 29 agents et leur aile.
insert into public.agent_overrides (agent_id, wing) values
  ('adrien', 'video'),
  ('lucas', 'video'),
  ('tom', 'video'),
  ('enzo', 'video'),
  ('nina', 'video'),
  ('romain', 'video'),
  ('marc', 'video'),
  ('yanis', 'video'),
  ('lou', 'video'),
  ('chloe', 'video'),
  ('sarah', 'video'),
  ('maxime', 'dev'),
  ('victor', 'dev'),
  ('camille', 'dev'),
  ('lea', 'dev'),
  ('hugo', 'dev'),
  ('ines', 'dev'),
  ('noah', 'dev'),
  ('sacha', 'dev'),
  ('jules', 'dev'),
  ('mila', 'dev'),
  ('clara', 'dev'),
  ('theo', 'dev'),
  ('ana', 'dev'),
  ('malo', 'dev'),
  ('zoe', 'dev'),
  ('ilan', 'dev'),
  ('paul', 'dev'),
  ('jade', 'dev');

-- Règles d'accès.
alter table public.accounts enable row level security;
alter table public.agent_overrides enable row level security;
alter table public.tool_connections enable row level security;

revoke all on public.accounts, public.agent_overrides, public.tool_connections from anon;
revoke all on public.accounts, public.agent_overrides, public.tool_connections from authenticated;
grant select on public.accounts to authenticated;
grant select, update on public.agent_overrides to authenticated;
grant select, insert, update on public.tool_connections to authenticated;

create policy accounts_read on public.accounts
  for select to authenticated using (true);

create policy overrides_read on public.agent_overrides
  for select to authenticated using (true);

-- RLS agit par ligne : la séparation par colonne (name / look) est faite par le déclencheur ci-dessous.
create policy overrides_update on public.agent_overrides
  for update to authenticated
  using (
    wing = (select a.wing from public.accounts a where a.user_id = auth.uid())
    or agent_id = (select a.agent_id from public.accounts a where a.user_id = auth.uid())
  )
  with check (
    wing = (select a.wing from public.accounts a where a.user_id = auth.uid())
    or agent_id = (select a.agent_id from public.accounts a where a.user_id = auth.uid())
  );

create policy tools_read on public.tool_connections
  for select to authenticated using (true);
create policy tools_insert on public.tool_connections
  for insert to authenticated with check (true);
create policy tools_update on public.tool_connections
  for update to authenticated using (true) with check (true);

-- Déclencheur : colonnes name / look.
create function public.agent_overrides_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  acc public.accounts%rowtype;
begin
  -- Sans utilisateur (service_role, administration) : pas de restriction. anon n'a aucun droit d'écriture.
  if auth.uid() is null then
    new.updated_at := now();
    return new;
  end if;
  select * into acc from public.accounts where user_id = auth.uid();
  if not found then
    raise exception 'compte inconnu' using errcode = '42501';
  end if;
  if new.agent_id is distinct from old.agent_id or new.wing is distinct from old.wing then
    raise exception 'agent_id et wing sont immuables' using errcode = '42501';
  end if;
  if new.name is distinct from old.name and old.wing <> acc.wing then
    raise exception 'renommage interdit hors de son aile' using errcode = '42501';
  end if;
  if new.look is distinct from old.look and old.agent_id <> acc.agent_id then
    raise exception 'avatar modifiable uniquement par son propriétaire' using errcode = '42501';
  end if;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;

create trigger agent_overrides_guard
  before update on public.agent_overrides
  for each row execute function public.agent_overrides_guard();

create function public.tool_connections_stamp() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;

create trigger tool_connections_stamp
  before insert or update on public.tool_connections
  for each row execute function public.tool_connections_stamp();

-- Temps réel.
alter publication supabase_realtime add table public.agent_overrides, public.tool_connections;
