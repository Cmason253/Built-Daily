-- Explicit table privileges for the API roles.
-- Newer Supabase projects no longer grant table access to `authenticated` automatically (the first live
-- verification failed with "permission denied" on every table). Row Level Security still decides
-- WHICH rows a user can see or change; these grants only let the API reach the tables at all.
-- * anon: nothing (migration 6 already revoked it).
-- * authenticated: select/insert/update/delete only. TRUNCATE, REFERENCES and TRIGGER are revoked,
--   because RLS does not apply to TRUNCATE.
-- * service_role: full access (server-only key; bypasses RLS by design, never shipped to a browser).

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
revoke truncate, references, trigger on all tables in schema public from authenticated, anon;
grant usage, select on all sequences in schema public to authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
