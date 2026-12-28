-- Bara för databastesterna: det minsta av Supabases inloggning och bildlagring som våra tabeller bygger på.
-- Sidtesterna använder de riktiga tjänsterna.
create schema auth;
create table auth.users (
  id uuid primary key, email text unique, email_confirmed_at timestamptz, last_sign_in_at timestamptz, created_at timestamptz default now()
);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;

create schema storage;
create table storage.buckets (id text primary key, name text not null, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated, service_role;
grant all on all tables in schema storage to anon, authenticated, service_role;
