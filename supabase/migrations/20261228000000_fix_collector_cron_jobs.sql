-- Repoint all remaining collector pg_cron jobs from the broken raw
-- net.http_post(..., 'application/json') call (which failed every run
-- with "ERROR: invalid input syntax for type json") to the working
-- invoke_edge_function(text) helper (20260818050000).
-- Also schedule world-bank-finance, aggregate-city-mood, and tonight-layer,
-- which were not scheduled on live.

do $$
declare
  j text;
  old_jobs text[] := array[
    'gdelt-sentiment-hourly',
    'waqi-health-hourly',
    'transitland-transport-hourly',
    'overpass-property-daily',
    'overpass-food-daily',
    'sportsdb-sport-daily',
    'ticketmaster-entertainment-daily',
    'gdelt-fashion-daily',
    'world-bank-finance-daily',
    'aggregate-city-mood-6h',
    'tonight-layer-daily',
    'city-news-refresh'
  ];
begin
  foreach j in array old_jobs loop
    begin
      perform cron.unschedule(j);
    exception when others then
      null;
    end;
  end loop;

  perform cron.schedule('gdelt-sentiment-hourly',           '0 * * * *',   $c$select invoke_edge_function('gdelt-sentiment');$c$);
  perform cron.schedule('waqi-health-hourly',               '15 * * * *',  $c$select invoke_edge_function('waqi-health');$c$);
  perform cron.schedule('transitland-transport-hourly',     '45 * * * *',  $c$select invoke_edge_function('transitland-transport');$c$);
  perform cron.schedule('overpass-property-daily',          '0 4 * * *',   $c$select invoke_edge_function('overpass-property');$c$);
  perform cron.schedule('overpass-food-daily',              '0 5 * * *',   $c$select invoke_edge_function('overpass-food');$c$);
  perform cron.schedule('sportsdb-sport-daily',             '0 6 * * *',   $c$select invoke_edge_function('sportsdb-sport');$c$);
  perform cron.schedule('ticketmaster-entertainment-daily', '0 7 * * *',   $c$select invoke_edge_function('ticketmaster-entertainment');$c$);
  perform cron.schedule('gdelt-fashion-daily',              '0 8 * * *',   $c$select invoke_edge_function('gdelt-fashion');$c$);
  perform cron.schedule('world-bank-finance-daily',         '20 2 * * *',  $c$select invoke_edge_function('world-bank-finance');$c$);
  perform cron.schedule('aggregate-city-mood-6h',           '50 */6 * * *',$c$select invoke_edge_function('aggregate-city-mood');$c$);
  perform cron.schedule('tonight-layer-daily',              '30 3 * * *',  $c$select invoke_edge_function('tonight-layer');$c$);
  perform cron.schedule('city-news-refresh',                '*/5 * * * *', $c$select invoke_edge_function('city-news');$c$);
exception when undefined_table or undefined_function or insufficient_privilege then
  raise notice 'pg_cron unavailable; collector schedules not updated';
end $$;
