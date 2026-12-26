-- Real deletion on a schedule (Supabase: enable the pg_cron extension first,
-- Database → Extensions → pg_cron). The access rules already hide expired data
-- the moment it expires; this job removes it from disk.
create extension if not exists pg_cron;
select cron.schedule('village-cleanup', '*/15 * * * *', $$ select public.village_cleanup() $$);
