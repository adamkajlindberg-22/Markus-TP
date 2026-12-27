-- Svep tillsammans, bevakningar, hem som inte annonseras och bildernas plats på planritningen.

-- Ett rum är för två personer och kräver inget konto. Rummen läses och skrivs bara av servern, som ser till
-- att ingen får veta vad den andra har svept nej till. Därför finns inga regler för besökare här.
create table public.swipe_rooms (
  id uuid primary key default gen_random_uuid(),
  kod text not null unique check (kod ~ '^[a-z0-9]{12}$'),
  skapad timestamptz not null default now(),
  giltig_till timestamptz not null default now() + interval '30 days'
);
create index on public.swipe_rooms (giltig_till);

create table public.swipe_room_members (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.swipe_rooms (id) on delete cascade,
  plats smallint not null check (plats in (1, 2)),
  nyckel text not null,
  skapad timestamptz not null default now(),
  unique (room_id, plats),
  unique (room_id, nyckel)
);
comment on column public.swipe_room_members.plats is 'Två platser, så att databasen själv hindrar en tredje person.';
comment on column public.swipe_room_members.nyckel is 'Kontrollvärde av webbläsarens kaka. Kakan sparas aldrig i klartext.';

create table public.swipe_room_votes (
  member_id uuid not null references public.swipe_room_members (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  gillar boolean not null,
  skapad timestamptz not null default now(),
  primary key (member_id, listing_id)
);
create index on public.swipe_room_votes (listing_id);

-- Bevakningar. Bara hem som publiceras efter att bevakningen slogs på ger mejl.
alter table public.saved_searches
  add column bevakad_fran timestamptz,
  add constraint saved_searches_bevakning_check check (not bevakning or bevakad_fran is not null);
alter table public.profiles
  add column bevaka_smak_fran timestamptz,
  add column avregistrering uuid not null default gen_random_uuid() unique;
comment on column public.profiles.bevaka_smak_fran is 'När besökaren började bevaka hem som liknar dem hen har gillat. Tomt betyder av.';
comment on column public.profiles.avregistrering is 'Nyckeln i mejlens avregistreringslänk. Den kan bara stänga av bevakningar.';
grant update (bevaka_smak_fran) on public.profiles to authenticated;

-- En rad per person och hem gör att ingen får två mejl om samma hem.
create table public.watch_mails (
  user_id uuid not null references auth.users (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  skickad timestamptz not null default now(),
  primary key (user_id, listing_id)
);
create index on public.watch_mails (listing_id);

-- Hem som inte annonseras. Adressen har medvetet ingen plats här, och priset sparas bara som en nivå.
create table public.unlisted_homes (
  id uuid primary key default gen_random_uuid(),
  omrade text not null check (btrim(omrade) <> '' and char_length(omrade) <= 80 and omrade !~ '[0-9]'),
  boendeform text not null check (btrim(boendeform) <> '' and char_length(boendeform) <= 80),
  rum numeric(3, 1) check (rum > 0),
  boarea numeric(6, 1) check (boarea > 0),
  pris_fran integer check (pris_fran >= 0 and pris_fran % 500000 = 0),
  saljaren_godkant timestamptz,
  synlig boolean not null default false,
  skapad timestamptz not null default now(),
  check (not synlig or saljaren_godkant is not null)
);
comment on column public.unlisted_homes.pris_fran is 'Början på ett spann om en halv miljon kronor';
comment on column public.unlisted_homes.saljaren_godkant is 'När mäklaren intygade att säljaren har godkänt att hemmet visas.';

-- Mäklarens eget namn på hemmet ligger för sig, så att det aldrig kan följa med till en besökare.
create table public.unlisted_home_notes (
  unlisted_home_id uuid primary key references public.unlisted_homes (id) on delete cascade,
  eget_namn text not null check (char_length(eget_namn) <= 120)
);

-- Var på planritningen fotot är taget, i procent från vänster och uppifrån. Mäklaren pekar ut det.
alter table public.listing_images
  add column plan_x numeric(4, 1) check (plan_x between 0 and 100),
  add column plan_y numeric(4, 1) check (plan_y between 0 and 100),
  add constraint listing_images_plan_check check ((plan_x is null) = (plan_y is null) and (typ = 'foto' or plan_x is null));

-- Punkterna hör till planritningen som visas. Försvinner den stämmer de inte längre.
create function intern.punkter_foljer_planritningen() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (
    select from public.listing_images i
    where i.listing_id = old.listing_id and i.typ = 'planritning' and i.ordning < old.ordning and i.id <> old.id
  ) then
    update public.listing_images set plan_x = null, plan_y = null where listing_id = old.listing_id and plan_x is not null;
  end if;
  return null;
end
$$;
create trigger punkter_vid_radering after delete on public.listing_images
  for each row when (old.typ = 'planritning') execute function intern.punkter_foljer_planritningen();
create trigger punkter_vid_byte after update of typ, fil on public.listing_images
  for each row when (old.typ = 'planritning' and (new.typ <> old.typ or new.fil <> old.fil)) execute function intern.punkter_foljer_planritningen();
revoke all on function intern.punkter_foljer_planritningen() from public;

alter table public.swipe_rooms enable row level security;
alter table public.swipe_room_members enable row level security;
alter table public.swipe_room_votes enable row level security;
alter table public.watch_mails enable row level security;
alter table public.unlisted_homes enable row level security;
alter table public.unlisted_home_notes enable row level security;
revoke all on public.swipe_rooms, public.swipe_room_members, public.swipe_room_votes, public.watch_mails, public.unlisted_homes,
  public.unlisted_home_notes from anon, authenticated;

grant select on public.watch_mails to authenticated;
create policy "Var och en ser vilka mejl som skickats" on public.watch_mails for select to authenticated
  using (user_id = (select auth.uid()));

grant select on public.unlisted_homes to anon, authenticated;
grant insert, update, delete on public.unlisted_homes to authenticated;
grant select, insert, update, delete on public.unlisted_home_notes to authenticated;
create policy "Hem som säljaren har godkänt är öppna" on public.unlisted_homes for select to anon, authenticated using (synlig);
create policy "Agenten sköter hem som inte annonseras" on public.unlisted_homes for all to authenticated using ((select intern.ar_agent()));
create policy "Agenten sköter sina egna namn" on public.unlisted_home_notes for all to authenticated using ((select intern.ar_agent()));
