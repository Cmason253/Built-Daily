-- Clients may undo (delete) their own habit completions. Previously only coaches could delete,
-- which made the client "Undo" action a silent no-op under RLS.
create policy habit_completions_client_delete on public.habit_completions for delete to authenticated
  using (client_id = (select auth.uid()));
