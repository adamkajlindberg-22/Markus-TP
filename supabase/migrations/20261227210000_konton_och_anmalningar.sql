-- Konton, sparade uppgifter och anmälningar till Markus.
-- Besökaren når bara sina egna rader. Anmälningar skrivs av servern och läses av rollen agent.

create schema intern;
revoke all on schema intern from public;
grant usage on schema intern to authenticated;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  namn text check (char_length(namn) <= 120),
  onskemal jsonb not null default '{}' check (jsonb_typeof(onskemal) = 'object' and pg_column_size(onskemal) <= 4000),
  roll text not null default 'besokare' check (roll in ('besokare', 'agent')),
  skapad timestamptz not null default now()
);

-- En anteckning kan finnas på ett hem som inte är sparat. Då är sparad tom.
create table public.saved_listings (
  user_id uuid not null references auth.users (id) on delete cascade,
  listing_id uuid not null references public.listings (id),
  sparad timestamptz,
  anteckning text not null default '' check (char_length(anteckning) <= 20000),
  primary key (user_id, listing_id),
  check (sparad is not null or anteckning <> '')
);
create index on public.saved_listings (listing_id);

create table public.swipes (
  user_id uuid not null references auth.users (id) on delete cascade,
  listing_id uuid not null references public.listings (id),
  gillar boolean not null,
  skapad timestamptz not null default now(),
  primary key (user_id, listing_id)
);
create index on public.swipes (listing_id);

create table public.saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  filter jsonb not null check (jsonb_typeof(filter) = 'object' and pg_column_size(filter) <= 2000),
  bevakning boolean not null default false,
  senast_skickad timestamptz,
  skapad timestamptz not null default now(),
  unique (user_id, filter)
);

create table public.leads (
  id uuid primary key,
  typ text not null check (typ in ('intresse', 'visning', 'vardering', 'onskemal', 'fraga')),
  listing_id uuid references public.listings (id),
  user_id uuid references auth.users (id) on delete set null,
  namn text not null check (btrim(namn) <> '' and char_length(namn) <= 120),
  epost text check (epost ~ '^[^\s@]+@[^\s@]+$' and char_length(epost) <= 254),
  telefon text check (btrim(telefon) <> '' and char_length(telefon) <= 40),
  meddelande text not null check (btrim(meddelande) <> '' and char_length(meddelande) <= 8000),
  status text not null default 'ny' check (status in ('ny', 'kontaktad', 'klar')),
  samtycke timestamptz not null,
  skapad timestamptz not null default now(),
  mejlad timestamptz,
  check (epost is not null or telefon is not null)
);
create index on public.leads (listing_id);
create index on public.leads (user_id);
create index on public.leads (lower(epost));
create index on public.leads (skapad) where mejlad is null;

comment on column public.leads.samtycke is 'När avsändaren godkände att uppgifterna sparas.';
comment on column public.leads.mejlad is 'När mejlet till Markus lämnades till mejltjänsten. Tomt betyder att det ska skickas igen.';

-- Räknar försök per avsändare. Nyckeln är ett kontrollvärde, aldrig en adress i klartext.
create table intern.forsok (
  nyckel text primary key,
  start timestamptz not null default now(),
  antal integer not null default 1
);
create index on intern.forsok (start);

alter table public.profiles enable row level security;
alter table public.saved_listings enable row level security;
alter table public.swipes enable row level security;
alter table public.saved_searches enable row level security;
alter table public.leads enable row level security;
alter table intern.forsok enable row level security;

revoke all on public.profiles, public.saved_listings, public.swipes, public.saved_searches, public.leads from anon, authenticated;
revoke all on intern.forsok from public, anon, authenticated;

-- Rollen går inte att ändra från sidan. Den sätts för hand i databasen.
grant select, insert (id, namn, onskemal), update (namn, onskemal) on public.profiles to authenticated;
grant select, insert, update, delete on public.saved_listings, public.swipes to authenticated;
grant select, insert, update, delete on public.saved_searches to authenticated;
grant select, update (status) on public.leads to authenticated;

create policy "Var och en når sin profil" on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "Var och en når sina sparade hem" on public.saved_listings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Var och en når sina svep" on public.swipes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Var och en når sina sökningar" on public.saved_searches for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Agenten läser anmälningar" on public.leads for select to authenticated
  using ((select roll from public.profiles where id = (select auth.uid())) = 'agent');
create policy "Agenten ändrar status" on public.leads for update to authenticated
  using ((select roll from public.profiles where id = (select auth.uid())) = 'agent');

-- En anmälan hör till kontot om den skickades inloggad. Skickades den utan inloggning
-- räcker det att mejladressen är kontots, förutsatt att kontot har bekräftat adressen.
create function intern.ar_min(lead public.leads) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    lead.user_id = auth.uid()
    or (lead.user_id is null and exists (
      select from auth.users u
      where u.id = auth.uid() and u.email_confirmed_at is not null and lower(u.email) = lower(lead.epost)
    )), false)
$$;

create function intern.mina_anmalningar()
returns table (id uuid, typ text, hem text, namn text, epost text, telefon text, meddelande text, samtycke timestamptz, skapad timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.id, l.typ, h.titel, l.namn, l.epost, l.telefon, l.meddelande, l.samtycke, l.skapad
  from public.leads l left join public.listings h on h.id = l.listing_id
  where intern.ar_min(l)
  order by l.skapad
$$;

create function intern.radera_mitt_konto() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Ingen är inloggad'; end if;
  delete from public.leads l where intern.ar_min(l);
  delete from auth.users where id = auth.uid();
end $$;

-- Sant om försöket ryms inom gränsen. Ett försök räknas även när det nekas. Fönstret får vara högst ett dygn.
create function intern.prova(vem text, hogst integer, fonster interval) returns boolean
language sql volatile set search_path = '' as $$
  delete from intern.forsok where nyckel in (
    select nyckel from intern.forsok where start < now() - interval '1 day' for update skip locked
  );
  insert into intern.forsok as f (nyckel) values (vem)
  on conflict (nyckel) do update set
    start = case when f.start < now() - fonster then now() else f.start end,
    antal = case when f.start < now() - fonster then 1 else f.antal + 1 end
  returning antal <= hogst
$$;

revoke all on all functions in schema intern from public, anon, authenticated;
grant execute on function intern.mina_anmalningar(), intern.radera_mitt_konto() to authenticated;
