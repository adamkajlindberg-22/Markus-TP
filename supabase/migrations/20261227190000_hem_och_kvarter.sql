-- Etapp 1: hem, bilder, egenskaper och husen på kartan över Täby Park.

create table public.buildings (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  form text not null,
  nal_x real not null,
  nal_y real not null,
  lage_ungefarligt boolean not null default false,
  ordning smallint not null default 0
);
comment on table public.buildings is 'Hus som kan lysa på kartan. Kartdata © OpenStreetMap contributors.';
comment on column public.buildings.form is 'SVG-bana i kartbildens koordinater';
comment on column public.buildings.lage_ungefarligt is 'Sidan talar om för besökaren att läget är ungefärligt';

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  kall_id text not null unique,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  titel text not null check (titel <> ''),
  tillagg text,
  gatuadress text,
  omrade text not null,
  status text not null check (status in ('salu', 'snart', 'ny')),
  boendeform text not null,
  pris integer check (pris > 0),
  fran_pris boolean not null default false,
  rum numeric(3, 1) check (rum > 0),
  boarea numeric(6, 1) check (boarea > 0),
  biarea numeric(6, 1) check (biarea > 0),
  tomt integer check (tomt > 0),
  avgift integer check (avgift > 0),
  avgift_kommentar text,
  drift integer check (drift > 0),
  hyrkop boolean not null default false,
  rubrik text,
  beskrivning text[] not null default '{}',
  hojdpunkter text[] not null default '{}',
  medmaklare text,
  annonslank text not null check (annonslank like 'https://%'),
  bildnotis text,
  visa_kalkyl boolean not null default true,
  building_id uuid references public.buildings (id) on delete set null,
  ordning integer not null default 0,
  kallordning integer not null default 0,
  publicerad timestamptz,
  senast_synkad timestamptz not null default now()
);
comment on column public.listings.kall_id is 'Objektets id hos Mäklarringen';
comment on column public.listings.gatuadress is 'Tom när annonsen inte anger någon adress';
comment on column public.listings.ordning is 'Markus urval';
comment on column public.listings.kallordning is 'Ordningen i Mäklarringens lista';
comment on column public.listings.publicerad is 'Tom eller i framtiden: hemmet syns inte för besökare';
comment on column public.listings.senast_synkad is 'När uppgifterna senast stämdes av mot källan';
create index listings_building_id on public.listings (building_id);

create table public.listing_images (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  typ text not null check (typ in ('foto', 'planritning')),
  ordning smallint not null check (ordning > 0),
  fil text not null,
  alt_text text not null check (alt_text <> ''),
  bredd integer not null check (bredd > 0),
  hojd integer not null check (hojd > 0),
  unique (listing_id, typ, ordning)
);

create table public.listing_features (
  listing_id uuid not null references public.listings (id) on delete cascade,
  egenskap text not null check (egenskap <> ''),
  ordning smallint not null default 0,
  primary key (listing_id, egenskap)
);

-- Behörighet: alla får läsa publicerade hem, ingen besökare får ändra något.
alter table public.buildings enable row level security;
alter table public.listings enable row level security;
alter table public.listing_images enable row level security;
alter table public.listing_features enable row level security;

revoke all on public.buildings, public.listings, public.listing_images, public.listing_features from anon, authenticated;
grant select on public.buildings, public.listings, public.listing_images, public.listing_features to anon, authenticated;

create policy "Publicerade hem är öppna" on public.listings
  for select to anon, authenticated
  using (publicerad <= now());

-- Frågan mot listings följer besökarens egen behörighet, så opublicerade hem räknas inte.
create policy "Bilder på publicerade hem är öppna" on public.listing_images
  for select to anon, authenticated
  using (exists (select from public.listings l where l.id = listing_id));

create policy "Egenskaper för publicerade hem är öppna" on public.listing_features
  for select to anon, authenticated
  using (exists (select from public.listings l where l.id = listing_id));

create policy "Hus med publicerade hem är öppna" on public.buildings
  for select to anon, authenticated
  using (exists (select from public.listings l where l.building_id = buildings.id));
