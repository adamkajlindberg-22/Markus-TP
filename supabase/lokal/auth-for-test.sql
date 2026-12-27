-- Bara för databastesterna: det minsta av Supabases inloggningsschema som våra tabeller bygger på.
-- Sidtesterna använder den riktiga inloggningstjänsten.
create schema auth;
create table auth.users (id uuid primary key, email text unique, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
