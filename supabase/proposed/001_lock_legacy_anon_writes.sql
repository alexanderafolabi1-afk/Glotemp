-- PROPOSED, NOT APPLIED, NOT in supabase/migrations/ (so `supabase db push`
-- will never run it by accident). Review, test on a branch DB, then move it
-- into migrations/ with a real timestamp.
--
-- WHY
-- 20260807000000 / 20260808140000 create policies on reporters, city_comments
-- and city_pulse_cache with `using (true)` / `with check (true)` and NO role
-- restriction, so they apply to the anon role. Supabase grants anon table
-- privileges by default, which means anyone holding the (public) publishable
-- key could INSERT/UPDATE/DELETE-by-update arbitrary rows: rewrite other
-- people's comments, set any reporter's stars, poison city_pulse_cache.
-- The only client code that writes these tables (tempo-economy.js:
-- submitComment/awardStars) is never called by any page, and the edge function
-- that writes city_pulse_cache uses the service role (bypasses RLS).
--
-- VERIFY FIRST (needs project access, not done in the audit):
--   select tablename, policyname, roles, cmd, qual, with_check
--   from pg_policies where schemaname='public' order by 1,2;
--   select grantee, table_name, privilege_type from information_schema.role_table_grants
--   where table_schema='public' and grantee in ('anon','authenticated');

begin;

-- reporters: nobody writes this from the browser.
drop policy if exists "reporters_insert" on reporters;
drop policy if exists "reporters_update" on reporters;
drop policy if exists "reporters_select" on reporters;
revoke insert, update, delete on reporters from anon, authenticated;
-- (reporters_select stays dropped: the legacy table holds email addresses.)
revoke select on reporters from anon;

-- city_comments: public read only.
drop policy if exists "city_comments_insert" on city_comments;
drop policy if exists "city_comments_update" on city_comments;
revoke insert, update, delete on city_comments from anon, authenticated;

-- city_pulse_cache: public read only; the aggregator uses the service role.
drop policy if exists "city_pulse_cache_insert" on city_pulse_cache;
drop policy if exists "city_pulse_cache_update" on city_pulse_cache;
revoke insert, update, delete on city_pulse_cache from anon, authenticated;

-- living_echo_log: policy comment says "edge function uses service role;
-- this allows anon too safely" - it does not; remove anon insert.
drop policy if exists "le_log_insert" on living_echo_log;

commit;
