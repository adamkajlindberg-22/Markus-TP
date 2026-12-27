-- Ett hem är nytt första gången det syns, inte varje gång Markus döljer och visar det.
alter table public.listings add column forst_publicerad timestamptz;
comment on column public.listings.forst_publicerad is 'När hemmet blev synligt första gången. Styr vilka som får mejl om det.';
update public.listings set forst_publicerad = publicerad;

create function intern.minns_forsta_publiceringen() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.publicerad is not null then
    new.forst_publicerad := coalesce(new.forst_publicerad, new.publicerad);
  elsif tg_op = 'UPDATE' and old.publicerad = old.forst_publicerad and old.publicerad > now() - interval '15 minutes' then
    -- Ett misstag som ångras innan någon har fått mejl räknas inte.
    new.forst_publicerad := null;
  end if;
  return new;
end $$;
create trigger minns_forsta_publiceringen before insert or update of publicerad on public.listings
  for each row execute function intern.minns_forsta_publiceringen();

-- Går mejlen till en person inte fram väntar vi allt längre, så att de aldrig stoppar mejlen till andra.
alter table public.profiles
  add column bevakning_forsokt timestamptz,
  add column bevakning_fel integer not null default 0;
comment on column public.profiles.bevakning_forsokt is 'När vi senast försökte mejla om nya hem.';
comment on column public.profiles.bevakning_fel is 'Hur många gånger i rad mejlet inte har gått fram.';
