-- Moves beer_tastings from the BJCP point scale (aroma 12, appearance 3, flavor 20, mouthfeel 5,
-- overall 10) to the 5-point scale of supabase/beer_tastings.sql. Run once, in one transaction:
--   supabase db query --linked -f supabase/migrations/2026-12-07-beer-tastings-five-point.sql
-- Each old score becomes score / maximum x 5, rounded to 0.1. Overall impression becomes the rating.
-- The rows as they were are copied to beer_tastings_backup_bjcp_points first. On the shared project
-- the backup was dropped on 2026-12-11, after the converted row was checked.

begin;

create table public.beer_tastings_backup_bjcp_points as table public.beer_tastings;
-- Only the service role reads the backup.
alter table public.beer_tastings_backup_bjcp_points enable row level security;
revoke all on public.beer_tastings_backup_bjcp_points from anon, authenticated;

alter table public.beer_tastings
  drop constraint beer_tastings_aroma_check,
  drop constraint beer_tastings_appearance_check,
  drop constraint beer_tastings_flavor_check,
  drop constraint beer_tastings_mouthfeel_check,
  drop constraint beer_tastings_overall_check;

alter table public.beer_tastings
  alter column aroma type numeric(2,1) using round(aroma::numeric / 12 * 5, 1),
  alter column appearance type numeric(2,1) using round(appearance::numeric / 3 * 5, 1),
  alter column flavor type numeric(2,1) using round(flavor::numeric / 20 * 5, 1),
  alter column mouthfeel type numeric(2,1) using round(mouthfeel::numeric / 5 * 5, 1),
  alter column overall type numeric(2,1) using round(overall::numeric / 10 * 5, 1);

alter table public.beer_tastings rename column overall to rating;
alter table public.beer_tastings rename column overall_notes to rating_notes;
alter table public.beer_tastings rename constraint beer_tastings_overall_notes_check to beer_tastings_rating_notes_check;

alter table public.beer_tastings
  add constraint beer_tastings_rating_check check (rating between 0 and 5),
  add constraint beer_tastings_aroma_check check (aroma between 0 and 5),
  add constraint beer_tastings_appearance_check check (appearance between 0 and 5),
  add constraint beer_tastings_flavor_check check (flavor between 0 and 5),
  add constraint beer_tastings_mouthfeel_check check (mouthfeel between 0 and 5),
  add column style_traits jsonb not null default '{}'::jsonb;

commit;
