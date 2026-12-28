-- Automatisk radering, besöksräkning och ett livstecken från de schemalagda jobben.

-- Tiden för radering räknas från när anmälan blev klar. Öppnas den igen börjar tiden om.
alter table public.leads add column klar_sedan timestamptz, add column oppnad_igen timestamptz;
update public.leads set klar_sedan = now() where status = 'klar';
create function intern.minns_nar_den_blev_klar() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status <> 'klar' then
    if tg_op = 'UPDATE' and old.status = 'klar' then new.oppnad_igen := now(); end if;
    new.klar_sedan := null;
  elsif tg_op = 'INSERT' or old.status <> 'klar' then new.klar_sedan := now();
  end if;
  return new;
end $$;
revoke all on function intern.minns_nar_den_blev_klar() from public;
create trigger minns_nar_den_blev_klar before insert or update of status on public.leads
  for each row execute function intern.minns_nar_den_blev_klar();
alter table public.leads add constraint leads_klar_sedan_check check ((status = 'klar') = (klar_sedan is not null));
create index on public.leads (klar_sedan) where status = 'klar';

alter table public.profiles add column senast_anvand date not null default current_date;
comment on column public.profiles.senast_anvand is 'Senaste dagen någon var inloggad på kontot. Styr när ett oanvänt konto raderas.';
grant update (senast_anvand) on public.profiles to authenticated;

-- Bara hem, dag och antal. Inget om vem som har besökt sidan.
create table public.listing_visits (
  listing_id uuid not null references public.listings (id) on delete cascade,
  dag date not null,
  antal integer not null check (antal > 0),
  primary key (listing_id, dag)
);
alter table public.listing_visits enable row level security;
revoke all on public.listing_visits from anon, authenticated;
grant select on public.listing_visits to authenticated;
create policy "Agenten läser besök" on public.listing_visits for select to authenticated using ((select intern.ar_agent()));

-- En enda rad: när jobben senast kördes klart.
create table intern.puls (
  bara_en boolean primary key default true check (bara_en),
  senast timestamptz not null
);
alter table intern.puls enable row level security;
revoke all on intern.puls from public, anon, authenticated;
