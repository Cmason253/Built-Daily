-- BUILT DAILY — 0042 Mentors see their own clients' payments
-- The Finance page now has a mentor view: what the mentor's current clients have paid and what is
-- still due. A mentor may read payment rows only for clients currently assigned to them (the same
-- rule as every other coaching table). Writes stay with the payment webhook (service role) only.
create policy payments_select_mentor on public.payments for select to authenticated
  using (app_private.is_assigned_mentor(client_id));
