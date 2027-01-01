-- BUILT DAILY — 0040 Remove / restore a client (administrator only)
-- Removing keeps every record (payments, notes, history) but:
--   * turns the login off (profiles.deactivated_at; the app refuses deactivated accounts),
--   * hides the client from every client list (the app filters deactivated profiles),
--   * cancels unpaid scheduled installments and marks open subscriptions canceled,
--   * removes them from the Crew chat.
-- It returns the Stripe subscription ids so the server can cancel billing in Stripe too.
-- Restoring turns the login back on and returns them to the chat. Cancelled payments stay cancelled.

create or replace function public.set_client_active(p_client uuid, p_active boolean)
returns text[] language plpgsql security definer set search_path = '' as $$
declare
  v_me   uuid := (select auth.uid());
  v_subs text[];
begin
  if not app_private.is_admin() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if not exists (select 1 from public.user_roles where user_id = p_client and role = 'client') then
    raise exception 'That person isn''t a client.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.user_roles where user_id = p_client and role in ('mentor', 'super_admin')) then
    raise exception 'Team members can''t be removed here. Use the Team page.' using errcode = '42501';
  end if;

  if p_active then
    update public.profiles set deactivated_at = null where id = p_client;
    update public.community_members set removed_at = null, removed_by = null where user_id = p_client;
    insert into public.audit_logs (actor_id, action, entity_type, entity_id, client_id)
    values (v_me, 'client.restored', 'profiles', p_client::text, p_client);
    return array[]::text[];
  end if;

  update public.profiles set deactivated_at = coalesce(deactivated_at, now()) where id = p_client;
  select coalesce(array_agg(stripe_subscription_id) filter (where stripe_subscription_id is not null), array[]::text[]) into v_subs
    from public.subscriptions where client_id = p_client and status in ('trialing', 'active', 'past_due', 'incomplete');
  update public.subscriptions set status = 'canceled'
    where client_id = p_client and status in ('trialing', 'active', 'past_due', 'incomplete');
  update public.payments set status = 'cancelled' where client_id = p_client and status = 'scheduled';
  update public.community_members set removed_at = coalesce(removed_at, now()), removed_by = v_me where user_id = p_client;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, client_id)
  values (v_me, 'client.removed', 'profiles', p_client::text, p_client);
  return v_subs;
end $$;

revoke all on function public.set_client_active(uuid, boolean) from public, anon;
grant execute on function public.set_client_active(uuid, boolean) to authenticated;
