-- Runs the MyWillApp check-in engine every hour by calling POST /api/cron/tick.
-- Run once in Supabase → SQL Editor, AFTER the app is deployed.
-- Replace the two placeholders below (your Vercel URL and the CRON_SECRET you set on Vercel).

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('mywillapp-tick') where exists (select 1 from cron.job where jobname = 'mywillapp-tick');

select cron.schedule(
  'mywillapp-tick',
  '0 * * * *',
  $$
  select net.http_post(
    url := 'https://YOUR-APP.vercel.app/api/cron/tick',
    headers := jsonb_build_object('Authorization', 'Bearer YOUR_CRON_SECRET', 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
  $$
);

-- Check it ran:  select * from cron.job_run_details order by start_time desc limit 5;
