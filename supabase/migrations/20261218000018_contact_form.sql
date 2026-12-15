-- 0018 — Public contact form.
--
-- Visitors (signed out) can send one message through `submit_contact_message`. It creates a CRM lead
-- (stage new_lead, source "Website contact form"), a lead activity, and a task for the administrator,
-- so nothing is missed even before the CRM screens exist. Visitors get no table access at all: the
-- function is the only way in, it validates every field, and it throttles abuse in the database
-- (the app also rate-limits by IP).

create or replace function public.submit_contact_message(
  p_name text, p_email text, p_phone text, p_topic text, p_message text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_name    text := btrim(coalesce(p_name, ''));
  v_email   text := lower(btrim(coalesce(p_email, '')));
  v_phone   text := nullif(btrim(coalesce(p_phone, '')), '');
  v_topic   text := btrim(coalesce(p_topic, ''));
  v_message text := btrim(coalesce(p_message, ''));
  v_owner   uuid;
  v_lead    uuid;
begin
  if char_length(v_name) not between 1 and 120 then raise exception 'Please enter your name.' using errcode = 'P0001'; end if;
  if char_length(v_email) > 320 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid email address.' using errcode = 'P0001';
  end if;
  if v_phone is not null and (char_length(v_phone) > 32 or v_phone !~ '^[0-9+(). -]+$') then
    raise exception 'Please check your phone number.' using errcode = 'P0001';
  end if;
  if v_topic not in ('mentorship', 'enrollment', 'billing', 'privacy', 'other') then
    raise exception 'Please choose a topic.' using errcode = 'P0001';
  end if;
  if char_length(v_message) not between 10 and 2000 then
    raise exception 'Please write a message of 10 to 2,000 characters.' using errcode = 'P0001';
  end if;

  -- Throttle: one message per address per 10 minutes, and a ceiling for the whole site.
  if exists (select 1 from public.leads where lower(email) = v_email and referral_source = 'Website contact form'
             and created_at > now() - interval '10 minutes') then
    raise exception 'We already have your message. We''ll reply soon.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.leads where referral_source = 'Website contact form'
      and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'We''re receiving a lot of messages right now. Please try again in an hour.' using errcode = 'P0001';
  end if;

  -- Owner: the longest-standing administrator, else the longest-standing mentor.
  select ur.user_id into v_owner from public.user_roles ur where ur.role = 'super_admin' order by ur.created_at limit 1;
  if v_owner is null then
    select ur.user_id into v_owner from public.user_roles ur where ur.role = 'mentor' order by ur.created_at limit 1;
  end if;

  insert into public.leads (owner_id, full_name, email, phone, referral_source, notes, stage)
  values (v_owner, v_name, v_email, v_phone, 'Website contact form',
          format('Contact form (%s): %s', v_topic, v_message), 'new_lead')
  returning id into v_lead;
  insert into public.lead_activities (lead_id, kind, summary)
  values (v_lead, 'email', format('Contact form message (%s)', v_topic));

  if v_owner is not null then
    insert into public.mentor_tasks (mentor_id, title, notes, priority, show_in_priorities, due_date)
    values (v_owner, left(format('Reply to %s (website, %s)', v_name, v_topic), 200),
            left(format('%s%s%s%s%s', v_email, coalesce(' · ' || v_phone, ''), E'\n\n', v_message, ''), 2000),
            'high', true, current_date);
  end if;
  -- Audit the operation only; the message itself stays in the CRM.
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (null, 'contact.submitted', 'lead', v_lead::text, jsonb_build_object('topic', v_topic));
end $$;

revoke all on function public.submit_contact_message(text, text, text, text, text) from public;
grant execute on function public.submit_contact_message(text, text, text, text, text) to anon, authenticated, service_role;
