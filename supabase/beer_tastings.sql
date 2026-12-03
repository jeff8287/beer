-- Tasting scores that visitors leave on the BCD Project brewing log (github.com/jeff8287/beer).
-- The Supabase project is shared with other projects (bjcp-app and others), so every table of this
-- site starts with "beer_". Apply or re-apply with:
--   supabase db query --linked -f supabase/beer_tastings.sql

create table if not exists public.beer_tastings (
  id uuid primary key default gen_random_uuid(),
  -- Recipe id on the site, such as "beer/2026-apa-01-rawr".
  recipe text not null check (recipe ~ '^[a-z0-9-]+/[a-z0-9-]+$' and char_length(recipe) <= 120),
  tasted_on date not null check (tasted_on >= date '2020-01-01'),
  taster text not null default '' check (char_length(taster) <= 40),
  aging text not null default '' check (char_length(aging) <= 40),
  -- BJCP scoresheet categories and their maximum points.
  aroma smallint not null check (aroma between 0 and 12),
  aroma_notes text not null default '' check (char_length(aroma_notes) <= 500),
  appearance smallint not null check (appearance between 0 and 3),
  appearance_notes text not null default '' check (char_length(appearance_notes) <= 500),
  flavor smallint not null check (flavor between 0 and 20),
  flavor_notes text not null default '' check (char_length(flavor_notes) <= 500),
  mouthfeel smallint not null check (mouthfeel between 0 and 5),
  mouthfeel_notes text not null default '' check (char_length(mouthfeel_notes) <= 500),
  overall smallint not null check (overall between 0 and 10),
  overall_notes text not null default '' check (char_length(overall_notes) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists beer_tastings_recipe_idx on public.beer_tastings (recipe, tasted_on);

-- Visitors submit without signing in. Reject dates in the future and slow down floods:
-- at most 30 new tastings across the whole site in any 10 minutes.
create or replace function public.beer_tastings_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.tasted_on > current_date + 1 then
    raise exception 'tasted_on is in the future';
  end if;
  if (select count(*) from public.beer_tastings where created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'too many tastings, try again later';
  end if;
  new.created_at := now();
  return new;
end
$$;

drop trigger if exists beer_tastings_guard on public.beer_tastings;
create trigger beer_tastings_guard
  before insert on public.beer_tastings
  for each row execute function public.beer_tastings_guard();

-- Anyone can read every tasting and add new ones. Nobody but the service role can change or delete them.
alter table public.beer_tastings enable row level security;

drop policy if exists "beer tastings are public" on public.beer_tastings;
create policy "beer tastings are public" on public.beer_tastings
  for select to anon, authenticated using (true);

drop policy if exists "anyone can add a beer tasting" on public.beer_tastings;
create policy "anyone can add a beer tasting" on public.beer_tastings
  for insert to anon, authenticated with check (true);

revoke all on public.beer_tastings from anon, authenticated;
grant select on public.beer_tastings to anon, authenticated;
grant insert (
  recipe, tasted_on, taster, aging,
  aroma, aroma_notes, appearance, appearance_notes, flavor, flavor_notes,
  mouthfeel, mouthfeel_notes, overall, overall_notes
) on public.beer_tastings to anon, authenticated;
grant all on public.beer_tastings to service_role;
