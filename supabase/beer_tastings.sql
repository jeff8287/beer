-- Tastings that visitors leave on the BCD Project brewing log (github.com/jeff8287/beer).
-- The Supabase project is shared with other projects (bjcp-app and others), so every table of this
-- site starts with "beer_". Apply or re-apply with:
--   supabase db query --linked -f supabase/beer_tastings.sql
-- A table created with the older BJCP point scale is moved to the 5-point scale by
-- supabase/migrations/2026-12-07-beer-tastings-five-point.sql.

create table if not exists public.beer_tastings (
  id uuid primary key default gen_random_uuid(),
  -- Recipe id on the site, such as "beer/2026-apa-01-rawr".
  recipe text not null check (recipe ~ '^[a-z0-9-]+/[a-z0-9-]+$' and char_length(recipe) <= 120),
  tasted_on date not null check (tasted_on >= date '2020-01-01'),
  taster text not null default '' check (char_length(taster) <= 40),
  aging text not null default '' check (char_length(aging) <= 40),
  -- Every item is out of 5 in steps of 0.1. The rating stands for the drink as a whole.
  rating numeric(2,1) not null check (rating between 0 and 5),
  rating_notes text not null default '' check (char_length(rating_notes) <= 500),
  aroma numeric(2,1) not null check (aroma between 0 and 5),
  aroma_notes text not null default '' check (char_length(aroma_notes) <= 500),
  appearance numeric(2,1) not null check (appearance between 0 and 5),
  appearance_notes text not null default '' check (char_length(appearance_notes) <= 500),
  flavor numeric(2,1) not null check (flavor between 0 and 5),
  flavor_notes text not null default '' check (char_length(flavor_notes) <= 500),
  mouthfeel numeric(2,1) not null check (mouthfeel between 0 and 5),
  mouthfeel_notes text not null default '' check (char_length(mouthfeel_notes) <= 500),
  -- The two traits that suit the recipe's style, such as {"roast": {"score": 4.2, "notes": ""}}.
  -- Keys are the trait keys of website/src/data/tasting.ts.
  style_traits jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists beer_tastings_recipe_idx on public.beer_tastings (recipe, tasted_on);

-- style_traits holds at most two traits from the site's list, each with a 0-5 score in steps of 0.1 and
-- a note of at most 500 characters.
create or replace function public.beer_tastings_valid_style_traits(traits jsonb) returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(traits) = 'object'
    and (select count(*) from jsonb_object_keys(traits)) <= 2
    and not exists (
      select 1
      from jsonb_each(traits) as trait(key, value)
      where trait.key not in (
          'balance', 'finish', 'hop_character', 'bitterness', 'juiciness', 'malt_character', 'roast',
          'yeast_character', 'spice', 'alcohol', 'sweetness', 'acidity', 'fruit', 'honey'
        )
        or jsonb_typeof(trait.value) <> 'object'
        or coalesce(jsonb_typeof(trait.value -> 'score'), 'missing') <> 'number'
        or (trait.value ->> 'score')::numeric not between 0 and 5
        or (trait.value ->> 'score')::numeric * 10 <> round((trait.value ->> 'score')::numeric * 10)
        or coalesce(jsonb_typeof(trait.value -> 'notes'), 'string') <> 'string'
        or char_length(coalesce(trait.value ->> 'notes', '')) > 500
        or exists (select 1 from jsonb_object_keys(trait.value) as field where field not in ('score', 'notes'))
    )
$$;

alter table public.beer_tastings drop constraint if exists beer_tastings_style_traits_check;
alter table public.beer_tastings add constraint beer_tastings_style_traits_check
  check (public.beer_tastings_valid_style_traits(style_traits));

-- Visitors submit without signing in. Even after the human check, reject dates in the future and slow
-- down floods: at most 30 new tastings across the whole site in any 10 minutes.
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

-- Anyone can read every tasting. New tastings arrive only through the beer-tasting Edge Function
-- (supabase/functions/beer-tasting), which checks a Cloudflare Turnstile token and inserts with the
-- service role. Browsers cannot add, change or delete rows themselves.
alter table public.beer_tastings enable row level security;

drop policy if exists "beer tastings are public" on public.beer_tastings;
create policy "beer tastings are public" on public.beer_tastings
  for select to anon, authenticated using (true);

-- Earlier versions let browsers insert directly.
drop policy if exists "anyone can add a beer tasting" on public.beer_tastings;

revoke all on public.beer_tastings from anon, authenticated;
grant select on public.beer_tastings to anon, authenticated;
grant all on public.beer_tastings to service_role;
