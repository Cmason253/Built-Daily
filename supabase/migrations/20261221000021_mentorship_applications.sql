-- 0021 — "Apply for mentorship" form, and inbound contact messages no longer count as outreach.
--
-- `submit_mentorship_application` lets a signed-out visitor who isn't ready to pay ask for a call. It
-- creates a CRM lead (stage new_lead, valued at the current paid-in-full mentorship price, follow-up due
-- today in the owner's time zone), an inbound note on the lead, and a high-priority "Call …" task for the
-- administrator. Like the contact form (0018), visitors get no table access: the function is the only
-- way in, it validates every field, and it throttles abuse.
--
-- Inbound website messages are logged as 'note' activities. 'call'/'email'/'sms'/'meeting' mean the
-- mentor reached out, which the pipeline's conversion funnel counts as "contacted".

create or replace function public.submit_mentorship_application(
  p_name text, p_email text, p_phone text, p_occupation text, p_is_business_owner boolean,
  p_goal text, p_obstacle text, p_heard_from text, p_best_time text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_name     text := btrim(coalesce(p_name, ''));
  v_email    text := lower(btrim(coalesce(p_email, '')));
  v_phone    text := btrim(coalesce(p_phone, ''));
  v_occ      text := nullif(btrim(coalesce(p_occupation, '')), '');
  v_goal     text := btrim(coalesce(p_goal, ''));
  v_obstacle text := nullif(btrim(coalesce(p_obstacle, '')), '');
  v_heard    text := nullif(btrim(coalesce(p_heard_from, '')), '');
  v_time     text := btrim(coalesce(p_best_time, ''));
  v_source   constant text := 'Website application';
  v_owner    uuid;
  v_tz       text;
  v_value    integer;
  v_today    date;
  v_lead     uuid;
begin
  if char_length(v_name) not between 1 and 120 then raise exception 'Please enter your name.' using errcode = 'P0001'; end if;
  if char_length(v_email) > 320 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid email address.' using errcode = 'P0001';
  end if;
  if char_length(v_phone) not between 7 and 32 or v_phone !~ '^[0-9+(). -]+$' then
    raise exception 'Please enter a phone number so Corey can call you.' using errcode = 'P0001';
  end if;
  if char_length(coalesce(v_occ, '')) > 120 then raise exception 'Please shorten your occupation.' using errcode = 'P0001'; end if;
  if char_length(v_goal) not between 5 and 1000 then
    raise exception 'Please share your main goal (5 to 1,000 characters).' using errcode = 'P0001';
  end if;
  if char_length(coalesce(v_obstacle, '')) > 1000 then raise exception 'Please keep it under 1,000 characters.' using errcode = 'P0001'; end if;
  if char_length(coalesce(v_heard, '')) > 120 then raise exception 'Please shorten how you heard about us.' using errcode = 'P0001'; end if;
  if v_time not in ('morning', 'midday', 'afternoon', 'evening', 'any') then
    raise exception 'Please choose the best time to call.' using errcode = 'P0001';
  end if;

  -- Throttle: one application per address per 24 hours, and a ceiling for the whole site.
  if exists (select 1 from public.leads where lower(email) = v_email and referral_source = v_source
             and created_at > now() - interval '24 hours') then
    raise exception 'We already have your application. Corey will be in touch soon.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.leads where referral_source = v_source and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'We''re receiving a lot of applications right now. Please try again in an hour.' using errcode = 'P0001';
  end if;

  -- Owner: the longest-standing administrator, else the longest-standing mentor.
  select ur.user_id into v_owner from public.user_roles ur where ur.role = 'super_admin' order by ur.created_at limit 1;
  if v_owner is null then
    select ur.user_id into v_owner from public.user_roles ur where ur.role = 'mentor' order by ur.created_at limit 1;
  end if;
  select coalesce((select timezone from public.profiles where id = v_owner), 'America/Los_Angeles') into v_tz;
  v_today := (now() at time zone v_tz)::date;

  -- Value: today's paid-in-full price for the mentorship.
  select min(pp.total_amount_cents) into v_value
    from public.payment_plans pp join public.products p on p.id = pp.product_id
   where p.kind = 'mentorship' and p.is_active and pp.is_active and not pp.is_custom and pp.kind = 'one_time';

  insert into public.leads (owner_id, full_name, email, phone, occupation, is_business_owner, referral_source,
                            primary_goals, notes, stage, estimated_value_cents, next_follow_up_on)
  values (v_owner, v_name, v_email, v_phone, v_occ, p_is_business_owner, v_source, v_goal,
          concat_ws(E'\n', 'Applied on the website.',
                    'Best time to call: ' || v_time,
                    'Biggest obstacle: ' || v_obstacle,
                    'Heard about BUILT DAILY from: ' || v_heard),
          'new_lead', v_value, v_today)
  returning id into v_lead;
  insert into public.lead_activities (lead_id, kind, summary)
  values (v_lead, 'note', 'Applied for mentorship on the website');

  if v_owner is not null then
    insert into public.mentor_tasks (mentor_id, title, notes, priority, show_in_priorities, due_date)
    values (v_owner, left(format('Call %s (mentorship application)', v_name), 200),
            left(concat_ws(E'\n', v_phone || ' · ' || v_email || ' · best time: ' || v_time, '', 'Goal: ' || v_goal,
                           'Obstacle: ' || v_obstacle), 2000),
            'high', true, v_today);
  end if;
  -- Audit the operation only; the answers stay in the CRM.
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (null, 'application.submitted', 'lead', v_lead::text, '{}'::jsonb);
end $$;

revoke all on function public.submit_mentorship_application(text, text, text, text, boolean, text, text, text, text) from public;
grant execute on function public.submit_mentorship_application(text, text, text, text, boolean, text, text, text, text) to anon, authenticated, service_role;

-- Contact form: log the inbound message as a note, not as an email the mentor sent.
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

  if exists (select 1 from public.leads where lower(email) = v_email and referral_source = 'Website contact form'
             and created_at > now() - interval '10 minutes') then
    raise exception 'We already have your message. We''ll reply soon.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.leads where referral_source = 'Website contact form'
      and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'We''re receiving a lot of messages right now. Please try again in an hour.' using errcode = 'P0001';
  end if;

  select ur.user_id into v_owner from public.user_roles ur where ur.role = 'super_admin' order by ur.created_at limit 1;
  if v_owner is null then
    select ur.user_id into v_owner from public.user_roles ur where ur.role = 'mentor' order by ur.created_at limit 1;
  end if;

  insert into public.leads (owner_id, full_name, email, phone, referral_source, notes, stage)
  values (v_owner, v_name, v_email, v_phone, 'Website contact form',
          format('Contact form (%s): %s', v_topic, v_message), 'new_lead')
  returning id into v_lead;
  insert into public.lead_activities (lead_id, kind, summary)
  values (v_lead, 'note', format('Contact form message (%s)', v_topic));

  if v_owner is not null then
    insert into public.mentor_tasks (mentor_id, title, notes, priority, show_in_priorities, due_date)
    values (v_owner, left(format('Reply to %s (website, %s)', v_name, v_topic), 200),
            left(format('%s%s%s%s%s', v_email, coalesce(' · ' || v_phone, ''), E'\n\n', v_message, ''), 2000),
            'high', true, current_date);
  end if;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (null, 'contact.submitted', 'lead', v_lead::text, jsonb_build_object('topic', v_topic));
end $$;

-- Existing inbound contact messages: reclassify as notes so they don't count as outreach.
update public.lead_activities set kind = 'note'
 where kind = 'email' and actor_id is null and summary like 'Contact form message (%';
