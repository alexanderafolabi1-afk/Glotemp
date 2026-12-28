import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.0";

// FIXED: every branch of fetchAirQuality (no token, HTTP failure, bad
// status, and even the "success" branch) unconditionally wrote
// hospital_quality and wellness_index as Math.random() -- there is no
// free WAQI field for either, so both were pure fabrication on every
// single row, regardless of whether the real air_quality_index call
// succeeded. air_quality_index itself also had a Math.random() fallback
// for every failure path, silently standing in for a real reading.
//
// Now: only air_quality_index is written, only when WAQI_API_TOKEN is
// set and the API call actually returns a real aqi value. Any failure
// (no token, bad HTTP, bad status, exception) writes nothing for that
// city rather than a fabricated number -- an honest gap, not a guess.
//
// COORDINATE-READY: uses WAQI's geo:lat;lon endpoint against each city's
// real city_points.lat/lon instead of a hardcoded city-name keyword map,
// so it's ready to cover all 300 cities the moment a real WAQI_API_TOKEN
// is configured. Without a real token every request 403s and nothing is
// written -- that is a real, disclosed gap, not something this code can
// fabricate its way around.
//
// HOURLY COVERAGE: the scheduled call used to walk every city in slug
// order inside one worker. The 18:15 UTC run on 28 Dec 2026 wrote
// abu-dhabi through cali (53 cities) between 18:15:08 and 18:17:30 and
// then stopped, about 150 seconds after the minute the cron fires. That
// matches the 150 second request idle timeout, not a WAQI failure: the
// next cities in slug order already had real readings from the afternoon.
// Each invocation now refreshes the stalest cities first and stops at
// RUN_BUDGET_MS, then chains another invocation for the cities it has
// not attempted yet. Cities WAQI cannot report are marked attempted for
// that chain so they are not retried in a loop, and they still write
// nothing.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const WAQI_API_TOKEN = Deno.env.get("WAQI_API_TOKEN");

const supabase = createClient(SUPABASE_URL ?? "", SUPABASE_SERVICE_ROLE_KEY ?? "");

const FULL_COVERAGE_LIMIT = 300;

// Stay well under the 150s idle timeout that cut the hourly run off.
const RUN_BUDGET_MS = 80_000;
const MAX_CHAIN_DEPTH = 16;
const WAQI_TIMEOUT_MS = 8_000;

interface CityRow { city_slug: string; lat: number; lon: number }

async function loadCities(): Promise<CityRow[]> {
  const { data, error } = await supabase
    .from("city_points")
    .select("city_slug,lat,lon")
    .order("city_slug", { ascending: true })
    .limit(FULL_COVERAGE_LIMIT);
  if (error) throw error;
  return data ?? [];
}

async function latestHealthFetch(): Promise<Map<string, number>> {
  const latest = new Map<string, number>();
  const pageSize = 1000;
  for (let from = 0; from < 20000; from += pageSize) {
    const { data, error } = await supabase
      .from("readings")
      .select("city_slug,fetched_at")
      .eq("vertical", "health")
      .eq("metric", "air_quality_index")
      .eq("source", "waqi")
      .order("fetched_at", { ascending: false })
      .range(from, from + pageSize - 1);
    if (error) {
      console.error(`[waqi-health] could not read previous health rows: ${error.message}`);
      break;
    }
    const rows = data ?? [];
    for (const row of rows) {
      if (!latest.has(row.city_slug)) latest.set(row.city_slug, Date.parse(row.fetched_at) || 0);
    }
    if (rows.length < pageSize) break;
    if (latest.size >= FULL_COVERAGE_LIMIT) break;
  }
  return latest;
}

async function fetchAirQuality(city: string, lat: number, lon: number): Promise<number | null> {
  if (!WAQI_API_TOKEN) {
    console.warn(`[waqi-health] ${city}: no WAQI_API_TOKEN set, skipping (no fabricated fallback)`);
    return null;
  }
  try {
    const url = `https://api.waqi.info/feed/geo:${lat};${lon}/?token=${WAQI_API_TOKEN}`;
    const response = await fetch(url, {
      headers: { "User-Agent": "glo-temp.com/1.0 (+https://glo-temp.com)" },
      signal: AbortSignal.timeout(WAQI_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.warn(`[waqi-health] ${city}: HTTP ${response.status}, skipping`);
      return null;
    }
    const data = await response.json();
    if (data.status !== "ok" || !data.data || typeof data.data.aqi !== "number") {
      console.warn(`[waqi-health] ${city}: WAQI status="${data.status}", skipping`);
      return null;
    }
    return data.data.aqi;
  } catch (error) {
    console.error(`[waqi-health] ${city}: exception - ${(error as Error).message}, skipping`);
    return null;
  }
}

async function insertReading(citySlug: string, metric: string, value: number, label: string, confidence: number): Promise<boolean> {
  const { error } = await supabase.from("readings").insert({
    city_slug: citySlug, vertical: "health", metric, value, label,
    source: "waqi", source_url: "https://waqi.info", confidence,
    fetched_at: new Date().toISOString(),
  });
  if (error) {
    console.error(`[waqi-health] insert failed for ${citySlug}/${metric}: ${error.message}`);
    return false;
  }
  return true;
}

function chainNext(done: string[], depth: number, scope: string[] | null) {
  const url = `${SUPABASE_URL}/functions/v1/waqi-health`;
  const p = fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY ?? ""}`,
    },
    body: JSON.stringify({ waqi_continue: true, done, depth, scope }),
  }).then((r) => r.text()).catch((e) => console.error(`[waqi-health] chain failed: ${e}`));
  try {
    // @ts-ignore EdgeRuntime is provided by Supabase
    if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) EdgeRuntime.waitUntil(p);
  } catch (_e) { /* ignore */ }
}

Deno.serve(async (req: Request) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return new Response(JSON.stringify({ success: false, error: "Missing Supabase credentials" }), {
      headers: { "Content-Type": "application/json" }, status: 500,
    });
  }

  const url = new URL(req.url);
  const limitParam = url.searchParams.get("limit");
  const limit = limitParam
    ? Math.min(Math.max(Number(limitParam) || FULL_COVERAGE_LIMIT, 1), FULL_COVERAGE_LIMIT)
    : FULL_COVERAGE_LIMIT;
  const rawSlugs = url.searchParams.get("slugs");
  const querySlugs = rawSlugs ? rawSlugs.split(",").map((s) => s.trim()).filter(Boolean) : undefined;

  try {
    const started = Date.now();
    const body = await req.json().catch(() => ({}));
    const done = new Set<string>(Array.isArray(body?.done) ? body.done.filter((s: unknown) => typeof s === "string") : []);
    const depth = Number(body?.depth) || 0;
    const bodyScope = Array.isArray(body?.scope) ? body.scope.filter((s: unknown) => typeof s === "string") : null;

    let cities = await loadCities();
    const scope = bodyScope ?? querySlugs ?? null;
    if (scope && scope.length) {
      const set = new Set(scope);
      cities = cities.filter((c) => set.has(c.city_slug));
    } else if (limit < FULL_COVERAGE_LIMIT) {
      cities = cities.slice(0, limit);
    }

    const latest = await latestHealthFetch();
    const ordered = cities
      .filter((c) => !done.has(c.city_slug))
      .sort((a, b) => {
        const diff = (latest.get(a.city_slug) ?? 0) - (latest.get(b.city_slug) ?? 0);
        return diff !== 0 ? diff : a.city_slug.localeCompare(b.city_slug);
      });

    let rowsWritten = 0;
    let citiesProcessed = 0;
    const attempted: string[] = [];
    const skipped: string[] = [];
    let stoppedForTime = false;

    for (const c of ordered) {
      if (Date.now() - started > RUN_BUDGET_MS) { stoppedForTime = true; break; }
      attempted.push(c.city_slug);
      done.add(c.city_slug);
      if (c.lat == null || c.lon == null) {
        skipped.push(c.city_slug);
        continue;
      }
      const aqi = await fetchAirQuality(c.city_slug, c.lat, c.lon);
      if (aqi === null) {
        skipped.push(c.city_slug);
        continue;
      }
      const ok = await insertReading(c.city_slug, "air_quality_index", aqi, "Air Quality Index", 0.85);
      if (ok) { rowsWritten++; citiesProcessed++; }
      else skipped.push(c.city_slug);
    }

    const scopeSlugs = cities.map((c) => c.city_slug);
    const remaining = scopeSlugs.filter((slug) => !done.has(slug));
    const chained = remaining.length > 0 && depth < MAX_CHAIN_DEPTH;
    if (chained) chainNext([...done], depth + 1, scopeSlugs);

    console.log(`[waqi-health] wrote ${rowsWritten} row(s) across ${citiesProcessed} cities; attempted ${attempted.length}; remaining ${remaining.length}; chained ${chained}; stoppedForTime ${stoppedForTime}; depth ${depth}`);

    return new Response(
      JSON.stringify({
        success: true,
        rows: rowsWritten,
        cities: citiesProcessed,
        checked: attempted.length,
        attempted,
        skipped,
        remaining: remaining.length,
        chained,
        depth,
      }),
      { headers: { "Content-Type": "application/json" }, status: 200 }
    );
  } catch (error) {
    console.error("[waqi-health] fatal error:", error);
    return new Response(JSON.stringify({ success: false, error: (error as Error).message }), {
      headers: { "Content-Type": "application/json" }, status: 500,
    });
  }
});
