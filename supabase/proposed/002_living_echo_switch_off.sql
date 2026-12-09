-- PROPOSED, NOT APPLIED. Lives outside supabase/migrations/ on purpose, so
-- `supabase db push` can never run it by accident. Review, run the read-only
-- checks in section 0 first, then apply section by section in the SQL editor
-- (or move into migrations/ with a real timestamp once approved).
--
-- Goal (owner decision, 9 Dec 2026): Living Echo off, and existing AI-generated
-- observations hidden from the public site and the paid API. Nothing here
-- DELETEs any row.

-- =====================================================================
-- 0. READ-ONLY CHECKS (run these first; they change nothing)
-- =====================================================================
-- Is the generator scheduled?
--   select jobid, jobname, schedule, command from cron.job
--   where jobname ilike '%living%' or command ilike '%living-echo%';
--
-- Does observations have the is_synthetic / persona_id columns at all?
-- (No migration in the repo adds them to `observations`; the Living Echo
--  schema migration only added them to city_comments.)
--   select column_name from information_schema.columns
--   where table_schema = 'public' and table_name = 'observations'
--     and column_name in ('is_synthetic', 'persona_id', 'user_id');
--
-- How many rows have no author? Every organic check-in is inserted by a
-- signed-in user (RLS: auth.uid() = user_id, FK ON DELETE CASCADE), and the
-- Living Echo insert deliberately omits user_id, so user_id IS NULL marks
-- synthetic rows:
--   select (user_id is null) as no_author, count(*) from observations group by 1;
--
-- Cross-check against the engine's own log (living_echo_log.comment_id holds
-- the id of the row it inserted into observations):
--   select count(*) from observations o
--   where exists (select 1 from living_echo_log l where l.comment_id = o.id);
--   -- rows that are logged but HAVE an author (should be 0):
--   select count(*) from observations o
--   where o.user_id is not null
--     and exists (select 1 from living_echo_log l where l.comment_id = o.id);

-- =====================================================================
-- 1. STOP THE SCHEDULE
-- =====================================================================
do $$
declare j record;
begin
  for j in
    select jobname from cron.job
    where jobname ilike '%living%' or command ilike '%living-echo%'
  loop
    perform cron.unschedule(j.jobname);
    raise notice 'unscheduled %', j.jobname;
  end loop;
exception when undefined_table or undefined_function or insufficient_privilege then
  raise notice 'pg_cron not available here: %', sqlerrm;
end $$;

-- Belt and braces: the engine's own pause flag (admin "Emergency pause").
update living_echo_global_state set is_paused = true, updated_at = now() where id = 1;

-- =====================================================================
-- 2. MAKE SURE THE MARKER COLUMNS EXIST ON observations
-- =====================================================================
alter table observations add column if not exists is_synthetic boolean not null default false;
alter table observations add column if not exists persona_id uuid;

-- Flag (do not delete) every row that has no author, plus anything the
-- engine logged. Reversible: set is_synthetic = false again.
update observations o
   set is_synthetic = true
 where o.is_synthetic = false
   and (
        o.user_id is null
        or exists (select 1 from living_echo_log l where l.comment_id = o.id)
   );

-- =====================================================================
-- 3. HIDE FLAGGED ROWS FROM THE PUBLIC (anon + signed-in users)
--    Restrictive policy = ANDed with the existing permissive
--    "observations_select_all using (true)". The service role and
--    SECURITY DEFINER functions are not affected, so the admin dashboard
--    still sees everything.
-- =====================================================================
drop policy if exists "observations_hide_synthetic" on observations;
create policy "observations_hide_synthetic" on observations
  as restrictive
  for select
  to anon, authenticated
  using (is_synthetic = false);

-- =====================================================================
-- 4. PAID API + PUBLIC WEIGHTED READING (SECURITY DEFINER => bypass RLS,
--    so they need their own filter)
-- =====================================================================
create or replace function api_city_reading(p_city_slug text, p_hours int default 24)
returns table (
  city_slug text,
  observations bigint,
  intensity numeric,
  band text,
  top_mode text,
  window_hours int,
  as_of timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_hours int := least(greatest(coalesce(p_hours, 24), 1), 168);
begin
  return query
  with recent as (
    select o.intensity as i, o.mode as m
    from observations o
    where o.city_slug = p_city_slug
      and o.created_at >= now() - make_interval(hours => v_hours)
      and o.is_synthetic = false          -- Living Echo rows excluded
  ),
  agg as (
    select count(*)::bigint as n, round(avg(r.i)::numeric, 2) as avg_i from recent r
  ),
  top as (
    select r.m as m from recent r group by r.m order by count(*) desc, r.m limit 1
  )
  select p_city_slug,
         agg.n,
         agg.avg_i,
         case
           when agg.n = 0 then 'unknown'
           when agg.avg_i >= 8 then 'charged'
           when agg.avg_i >= 6.5 then 'warm'
           when agg.avg_i >= 4.5 then 'steady'
           when agg.avg_i >= 3 then 'restrained'
           else 'low'
         end,
         (select t.m from top t),
         v_hours,
         now()
  from agg;
end;
$$;

create or replace function city_reading_weighted(p_city_slug text, p_hours int default 24)
returns table (
  city_slug text,
  observations bigint,
  verified bigint,
  intensity numeric,
  weighting text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_hours int := least(greatest(coalesce(p_hours, 24), 1), 168);
begin
  return query
  with recent as (
    select o.intensity as i, o.verify_method as vm
    from observations o
    where o.city_slug = p_city_slug
      and o.created_at >= now() - make_interval(hours => v_hours)
      and o.is_synthetic = false          -- Living Echo rows excluded
  ),
  counted as (
    select count(*)::bigint as n,
           count(*) filter (where r.vm is not null)::bigint as v,
           round(avg(r.i)::numeric, 2) as plain,
           case when sum(observation_weight(r.vm)) > 0
                then round((sum(r.i * observation_weight(r.vm)) / sum(observation_weight(r.vm)))::numeric, 2)
           end as weighted
    from recent r
  )
  select p_city_slug,
         c.n,
         c.v,
         case when c.v = 0 then c.plain else c.weighted end,
         case when c.v = 0 then 'equal' else 'weighted' end
  from counted c;
end;
$$;

-- =====================================================================
-- 5. VERIFY (read-only)
-- =====================================================================
--   select jobname from cron.job where jobname ilike '%living%';          -- 0 rows
--   select is_paused from living_echo_global_state where id = 1;          -- true
--   select is_synthetic, count(*) from observations group by 1;
--   select * from api_city_reading('london', 168);
