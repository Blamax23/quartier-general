-- Connecteurs réels : l'état « connecté » d'un logiciel n'est plus un bouton factice du QG.
-- Il est écrit par le runner (qg.mjs connectors) à chaque run d'un agent : connecté si le secret
-- du connecteur existait dans qg-runner, non connecté s'il est au catalogue sans secret.
-- Les comptes connectés lisent seulement.

-- Fin de la démo : plus aucune écriture depuis le QG, et l'ancien état factice est remis à zéro.
drop policy tools_insert on public.tool_connections;
drop policy tools_update on public.tool_connections;
revoke insert, update, delete on public.tool_connections from authenticated;
update public.tool_connections set connected = false;

/** Le runner rapporte les connecteurs branchés (`p_seen`) ou attendus sans secret (`p_missing`). */
create function public.mission_connectors(p_id uuid, p_token text, p_seen text[], p_missing text[]) returns void
language plpgsql volatile security definer set search_path = public, extensions, pg_temp as $$
declare
  v_tool text;
begin
  perform public._mission_check(p_id, p_token);
  if coalesce(cardinality(p_seen), 0) + coalesce(cardinality(p_missing), 0) > 50 then
    raise exception 'Trop de connecteurs.' using errcode = 'P0001';
  end if;
  foreach v_tool in array coalesce(p_seen, '{}') || coalesce(p_missing, '{}') loop
    if v_tool is null or v_tool !~ '^[a-z0-9-]{1,40}$' then
      raise exception 'Identifiant de connecteur invalide.' using errcode = 'P0001';
    end if;
  end loop;
  insert into public.tool_connections (tool_id, connected)
  select t, true from unnest(coalesce(p_seen, '{}')) t
  on conflict (tool_id) do update set connected = true;
  insert into public.tool_connections (tool_id, connected)
  select t, false from unnest(coalesce(p_missing, '{}')) t
  where t <> all (coalesce(p_seen, '{}'))
  on conflict (tool_id) do update set connected = false;
end;
$$;

revoke execute on function public.mission_connectors(uuid, text, text[], text[]) from public, anon, authenticated, service_role;
grant execute on function public.mission_connectors(uuid, text, text[], text[]) to anon;
