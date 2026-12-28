import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.0";

// FIXED: active_participation was always Math.random(), with no real
// TheSportsDB field behind it -- pure fabrication on every row.
// sports_venues was a made-up constant ("+5 per resolved team"), not a
// measured venue count -- removed too, since a constant dressed up as a
// count is still not real data.
//
// Now: only major_events is written, derived from each resolved team's
// real recent-event count via TheSportsDB's free public test key. A city
// with zero resolvable teams writes nothing.
//
// Not coordinate-expandable: TheSportsDB has no lat/lon radius search,
// only team-name lookup, so this stays scoped to cities with a confirmed
// real team mapping rather than a forced 300-city list.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const supabase = createClient(SUPABASE_URL ?? "", SUPABASE_SERVICE_ROLE_KEY ?? "");

// TheSportsDB's public free test key. The old key "3" is permanently
// disabled (HTTP 403, "Please use the new test key 123"), which is why
// this collector stopped writing sport rows.
const SPORTSDB_KEY = "123";

const cityTeams: Record<string, string[]> = {
  "tokyo": ["Tokyo Verdy", "Tokyo Metropolitan Police"],
  "nyc": ["New York Yankees", "New York Knicks"],
  "london": ["Arsenal", "Chelsea"],
  "paris": ["Paris Saint Germain"],
  "berlin": ["Hertha Berlin"],
  "singapore": ["Young Lions"],
  "toronto": ["Toronto FC"],
  "sydney": ["Sydney FC"],
  "bangkok": ["Bangkok United"],
  "shanghai": ["Shanghai Port"],
  "hong-kong": ["Hong Kong 1"],
  "delhi": ["Delhi Capitals"],
  "mumbai": ["Mumbai Indians"],
  "sao-paulo": ["São Paulo FC"],
  "mexico-city": ["Club América"],
  "cairo": ["Al Ahly"],
  "seoul": ["FC Seoul"],
  "medellin": ["Atletico Nacional"],
  "buenos-aires": ["Boca Juniors"],
};

// The free test key allows about 30 requests a minute. This collector
// makes two requests per team, so unpaced calls were refused after the
// first three cities and only Tokyo, New York and London were written.
let lastCall = 0;
async function pace() {
  const wait = lastCall + 2100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall = Date.now();
}

const diag: string[] = [];

async function resolveTeamId(teamName: string): Promise<string | null> {
  const url = `https://www.thesportsdb.com/api/v1/json/${SPORTSDB_KEY}/searchteams.php?t=${encodeURIComponent(teamName)}`;
  await pace();
  const response = await fetch(url, { headers: { "User-Agent": "glo-temp.com/1.0 (+https://glo-temp.com)" } });
  if (!response.ok) {
    diag.push(`search ${teamName}: HTTP ${response.status} ${(await response.text().catch(() => "")).slice(0, 80)}`);
    return null;
  }
  const data = await response.json().catch(() => null);
  const id = data?.teams?.[0]?.idTeam ?? null;
  if (!id) diag.push(`search ${teamName}: no team`);
  return id;
}

async function fetchSportData(city: string, teams: string[]) {
  try {
    let eventCount = 0;
    let teamsResolved = 0;

    for (const team of teams) {
      const teamId = await resolveTeamId(team);
      if (!teamId) {
        console.warn(`[sportsdb-sport] ${city}: could not resolve team ID for "${team}"`);
        continue;
      }
      const url = `https://www.thesportsdb.com/api/v1/json/${SPORTSDB_KEY}/eventslast.php?id=${teamId}`;
      await pace();
      const response = await fetch(url, { headers: { "User-Agent": "glo-temp.com/1.0 (+https://glo-temp.com)" } });
      if (!response.ok) {
        diag.push(`${city}/${team}: eventslast HTTP ${response.status}`);
        continue;
      }
      const data = await response.json();
      if (data.results) eventCount += data.results.length;
      teamsResolved++;
    }

    if (teamsResolved === 0) {
      console.warn(`[sportsdb-sport] ${city}: no teams resolved`);
      return null;
    }

    return {
      major_events: Math.min(12, Math.max(1, Math.ceil(eventCount / 10))),
      confidence: eventCount > 0 ? 0.75 : 0.5,
    };
  } catch (error) {
    console.error(`[sportsdb-sport] ${city}: exception - ${(error as Error).message}`);
    return null;
  }
}

async function insertReading(citySlug: string, metric: string, value: number, label: string, confidence: number): Promise<boolean> {
  const { error } = await supabase.from("readings").insert({
    city_slug: citySlug, vertical: "sport", metric, value, label,
    source: "sportsdb", source_url: "https://www.thesportsdb.com", confidence,
    fetched_at: new Date().toISOString(),
  });
  if (error) {
    diag.push(`insert ${citySlug}: ${error.message}`);
    return false;
  }
  return true;
}

Deno.serve(async (_req: Request) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return new Response(JSON.stringify({ success: false, error: "Missing Supabase credentials" }), {
      headers: { "Content-Type": "application/json" }, status: 500,
    });
  }

  try {
    let rowsWritten = 0;
    let citiesProcessed = 0;

    for (const [city, teams] of Object.entries(cityTeams)) {
      const result = await fetchSportData(city, teams);
      if (!result) continue;
      const ok = await insertReading(city, "major_events", result.major_events, "Major sporting events, recent", result.confidence);
      if (ok) { rowsWritten++; citiesProcessed++; }
    }

    console.log(`[sportsdb-sport] wrote ${rowsWritten} row(s) across ${citiesProcessed} of ${Object.keys(cityTeams).length} cities`);

    return new Response(
      JSON.stringify({ success: true, rows: rowsWritten, cities: citiesProcessed, diag }),
      { headers: { "Content-Type": "application/json" }, status: 200 }
    );
  } catch (error) {
    console.error("[sportsdb-sport] fatal error:", error);
    return new Response(JSON.stringify({ success: false, error: (error as Error).message }), {
      headers: { "Content-Type": "application/json" }, status: 500,
    });
  }
});
