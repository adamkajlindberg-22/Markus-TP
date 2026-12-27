-- Bara för vanlig Postgres. I Supabase finns rollerna redan.
do $$
begin
  if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;

grant usage on schema public to anon, authenticated, service_role;

-- Som i Supabase: nya tabeller är öppna för alla roller tills migreringen säger något annat.
-- Därmed avslöjar testerna en migrering som glömmer att stänga en tabell.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
