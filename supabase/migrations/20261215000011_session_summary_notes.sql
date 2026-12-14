-- In-call notes meant for the client are held as 'summary' notes: coach-only until the mentor approves the
-- session summary, which is then shared as a 'client' note. Clients' read policy already requires
-- visibility = 'client', so 'summary' notes are never visible to them.
alter table public.session_notes drop constraint session_notes_visibility_check;
alter table public.session_notes add constraint session_notes_visibility_check
  check (visibility in ('private','client','summary'));
