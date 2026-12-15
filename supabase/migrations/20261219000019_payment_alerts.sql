-- 0019 — Payment alerts from Stripe.
--
-- Disputes (chargebacks), early fraud warnings and failed delayed payments need a person to act
-- quickly. The verified Stripe webhook (service role only) calls `flag_payment_issue`, which creates
-- one high-priority task for the administrator per Stripe object, and audits the operation.

create or replace function public.flag_payment_issue(p_kind text, p_reference text, p_title text, p_notes text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_title text := left(btrim(coalesce(p_title, '')), 200);
begin
  if p_kind not in ('dispute', 'fraud_warning', 'payment_failed') then
    raise exception 'Unknown payment issue kind' using errcode = 'P0001';
  end if;
  if char_length(coalesce(p_reference, '')) not between 3 and 255 or char_length(v_title) < 2 then
    raise exception 'Invalid payment issue' using errcode = 'P0001';
  end if;
  -- One task per Stripe object (webhook retries and repeated events never duplicate it).
  if exists (select 1 from public.audit_logs where action = 'payment.flagged' and entity_id = p_reference) then
    return false;
  end if;
  select ur.user_id into v_owner from public.user_roles ur where ur.role = 'super_admin' order by ur.created_at limit 1;
  if v_owner is not null then
    insert into public.mentor_tasks (mentor_id, title, notes, priority, show_in_priorities, due_date)
    values (v_owner, v_title, left(coalesce(p_notes, ''), 2000), 'high', true, current_date);
  end if;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (null, 'payment.flagged', 'stripe', p_reference, jsonb_build_object('kind', p_kind));
  return true;
end $$;

revoke all on function public.flag_payment_issue(text, text, text, text) from public, anon, authenticated;
grant execute on function public.flag_payment_issue(text, text, text, text) to service_role;
