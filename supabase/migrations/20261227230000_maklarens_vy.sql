-- Mäklarens egen vy: rollen agent lägger till och ändrar hem, bilder och visningstider.
-- Besökaren ser fortfarande bara det som är publicerat.

create function intern.ar_agent() returns boolean
language sql stable set search_path = '' as $$
  select exists (select from public.profiles where id = auth.uid() and roll = 'agent')
$$;
revoke all on function intern.ar_agent() from public;
grant execute on function intern.ar_agent() to authenticated;

-- Hem som mäklaren lägger till själv finns inte hos Mäklarringen.
alter table public.listings
  alter column kall_id drop not null,
  alter column annonslank drop not null,
  drop constraint listings_status_check,
  add constraint listings_status_check check (status in ('salu', 'snart', 'ny', 'sald')),
  add column egna text[] not null default '{}',
  add column kalla jsonb,
  add column saknas_sedan timestamptz,
  add column saknas_besvarad timestamptz;
comment on column public.listings.egna is 'Fält som mäklaren har ändrat själv. Hämtningen rör dem inte.';
comment on column public.listings.kalla is 'Uppgifterna som de såg ut hos Mäklarringen vid senaste hämtningen. Bara det som har ändrats sedan dess skrivs.';
comment on column public.listings.saknas_sedan is 'När hemmet slutade finnas hos Mäklarringen. Hemmet ligger kvar tills mäklaren bestämmer.';
comment on column public.listings.saknas_besvarad is 'När mäklaren svarade på vad som ska hända med hemmet.';

-- Bilder kan laddas upp innan de har fått en beskrivning, men syns inte för besökare förrän de har en.
-- Ordningen prövas efter hela ändringen, annars går det inte att byta plats på två bilder.
alter table public.listing_images
  drop constraint listing_images_alt_text_check,
  drop constraint listing_images_listing_id_typ_ordning_key,
  add constraint listing_images_listing_id_typ_ordning_key unique (listing_id, typ, ordning) deferrable initially immediate,
  add column rum text;
comment on column public.listing_images.rum is 'Rummet som bilden visar';

create table public.viewings (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  start timestamptz not null,
  slut timestamptz not null,
  platser smallint check (platser > 0),
  kall_id text,
  skapad timestamptz not null default now(),
  unique (listing_id, start),
  check (slut > start and slut <= start + interval '1 day')
);
comment on column public.viewings.platser is 'Tom: ingen gräns';
comment on column public.viewings.kall_id is 'Visningens id hos Mäklarringen. Tomt när mäklaren själv har lagt till den eller ändrat tiden.';

alter table public.leads
  add column viewing_id uuid references public.viewings (id) on delete set null,
  add column visning timestamptz;
create index on public.leads (viewing_id);
comment on column public.leads.visning is 'Tiden besökaren valde. Den finns kvar även om visningen tas bort.';

-- Svarar bara ja eller nej. Hur många som har anmält sig syns inte för besökare. Samma person räknas en gång.
create function intern.fullbokad(visning uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select v.platser <= (select count(distinct coalesce(lower(l.epost), l.telefon)) from public.leads l where l.viewing_id = v.id)
    from public.viewings v where v.id = visning
  ), false)
$$;
revoke all on function intern.fullbokad(uuid) from public;
grant usage on schema intern to anon;
grant execute on function intern.fullbokad(uuid) to anon, authenticated;

create table public.hamtningar (
  id bigint generated always as identity primary key,
  start timestamptz not null default now(),
  slut timestamptz,
  fel text,
  nya integer not null default 0,
  andrade integer not null default 0,
  saknade integer not null default 0,
  varnad timestamptz
);
create index on public.hamtningar (start desc);
comment on table public.hamtningar is 'En rad per hämtning från Mäklarringen';
comment on column public.hamtningar.fel is 'Varför hämtningen avbröts. Då ändrades ingenting.';

alter table public.viewings enable row level security;
alter table public.hamtningar enable row level security;
revoke all on public.viewings, public.hamtningar from anon, authenticated;

grant select on public.viewings to anon, authenticated;
grant insert, update, delete on public.listings, public.listing_images, public.listing_features, public.viewings to authenticated;
grant delete on public.leads to authenticated;
grant select on public.hamtningar to authenticated;

create policy "Visningar av publicerade hem är öppna" on public.viewings
  for select to anon, authenticated
  using (exists (select from public.listings l where l.id = listing_id));

drop policy "Bilder på publicerade hem är öppna" on public.listing_images;
create policy "Bilder på publicerade hem är öppna" on public.listing_images
  for select to anon, authenticated
  using (alt_text <> '' and exists (select from public.listings l where l.id = listing_id));

create policy "Agenten läser alla hem" on public.listings for select to authenticated using ((select intern.ar_agent()));
create policy "Agenten lägger till hem" on public.listings for insert to authenticated with check ((select intern.ar_agent()));
create policy "Agenten ändrar hem" on public.listings for update to authenticated using ((select intern.ar_agent()));
-- Hem från Mäklarringen och hem som syns på sidan kan bara döljas.
create policy "Agenten raderar egna dolda hem" on public.listings for delete to authenticated
  using ((select intern.ar_agent()) and kall_id is null and publicerad is null);

create policy "Agenten sköter bilder" on public.listing_images for all to authenticated using ((select intern.ar_agent()));
create policy "Agenten sköter egenskaper" on public.listing_features for all to authenticated using ((select intern.ar_agent()));
create policy "Agenten sköter visningar" on public.viewings for all to authenticated using ((select intern.ar_agent()));
create policy "Agenten ser alla hus" on public.buildings for select to authenticated using ((select intern.ar_agent()));
create policy "Agenten raderar anmälningar" on public.leads for delete to authenticated using ((select intern.ar_agent()));
create policy "Agenten läser hämtningar" on public.hamtningar for select to authenticated using ((select intern.ar_agent()));

-- Bildlagringen. Vem som helst kan öppna en bild vars adress den känner till, bara agenten kan ladda upp och radera.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('hem', 'hem', true, 5000000, '{image/webp}');
create policy "Agenten läser hembilder" on storage.objects for select to authenticated
  using (bucket_id = 'hem' and (select intern.ar_agent()));
create policy "Agenten laddar upp hembilder" on storage.objects for insert to authenticated
  with check (bucket_id = 'hem' and (select intern.ar_agent()));
create policy "Agenten raderar hembilder" on storage.objects for delete to authenticated
  using (bucket_id = 'hem' and (select intern.ar_agent()));
