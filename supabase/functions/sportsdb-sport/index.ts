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

// Team ids verified against TheSportsDB search on 28 Dec 2026. Looking
// the id up by name on every run doubled the requests and pushed the
// free key into HTTP 429. "Hertha Berlin" resolved to the women's side,
// so Berlin uses Hertha BSC (id 133658).
const cityTeams: Record<string, Array<{ name: string; id: string }>> = {
  "tokyo": [{ name: "Tokyo Verdy", id: "139901" }, { name: "Tokyo Metropolitan Police", id: "154894" }],
  "nyc": [{ name: "New York Yankees", id: "135260" }, { name: "New York Knicks", id: "134862" }],
  "london": [{ name: "Arsenal", id: "133604" }, { name: "Chelsea", id: "133610" }],
  "paris": [{ name: "Paris Saint-Germain", id: "133714" }],
  "berlin": [{ name: "Hertha BSC", id: "133658" }],
  "singapore": [{ name: "Young Lions", id: "139388" }],
  "toronto": [{ name: "Toronto FC", id: "134148" }],
  "sydney": [{ name: "Sydney FC", id: "134473" }],
  "bangkok": [{ name: "Bangkok United", id: "139222" }],
  "shanghai": [{ name: "Shanghai Port", id: "134640" }],
  "hong-kong": [{ name: "Hong Kong", id: "140150" }],
  "delhi": [{ name: "Delhi Capitals", id: "135792" }],
  "mumbai": [{ name: "Mumbai Indians", id: "135795" }],
  "sao-paulo": [{ name: "São Paulo FC", id: "145996" }],
  "mexico-city": [{ name: "América", id: "134193" }],
  "cairo": [{ name: "Al Ahly", id: "138995" }],
  "seoul": [{ name: "FC Seoul", id: "138115" }],
  "medellin": [{ name: "Atlético Nacional", id: "137607" }],
  "buenos-aires": [{ name: "Boca Juniors", id: "135156" }],
  // Added 28 Dec 2026. One verified TheSportsDB team per city, checked by
  // sport, league, country and location so an ambiguous name search is not
  // used. Guangzhou and Shenzhen are omitted: their curated clubs are listed
  // as defunct. Cities with no reliable local team are left out.
  "madrid": [{ name: "Real Madrid", id: "133738" }],
  "barcelona": [{ name: "Barcelona", id: "133739" }],
  "rome": [{ name: "Roma", id: "133682" }],
  "milan": [{ name: "AC Milan", id: "133667" }],
  "munich": [{ name: "Bayern Munich", id: "133664" }],
  "amsterdam": [{ name: "Ajax", id: "133772" }],
  "lisbon": [{ name: "Benfica", id: "134108" }],
  "porto": [{ name: "Porto", id: "134114" }],
  "vienna": [{ name: "Rapid Vienna", id: "134021" }],
  "prague": [{ name: "Slavia Prague", id: "136036" }],
  "warsaw": [{ name: "Legia Warsaw", id: "133992" }],
  "stockholm": [{ name: "AIK", id: "134011" }],
  "copenhagen": [{ name: "FC Copenhagen", id: "133898" }],
  "oslo": [{ name: "Vålerenga", id: "134574" }],
  "helsinki": [{ name: "HJK Helsinki", id: "133953" }],
  "athens": [{ name: "Panathinaikos", id: "133746" }],
  "bucharest": [{ name: "FCSB", id: "134005" }],
  "kyiv": [{ name: "Dynamo Kyiv", id: "133944" }],
  "dublin": [{ name: "Shamrock Rovers", id: "133978" }],
  "brussels": [{ name: "Anderlecht", id: "133776" }],
  "zurich": [{ name: "Zürich", id: "134396" }],
  "hamburg": [{ name: "Hamburg", id: "133651" }],
  "edinburgh": [{ name: "Heart of Midlothian", id: "133643" }],
  "seville": [{ name: "Sevilla", id: "133735" }],
  "sofia": [{ name: "Levski Sofia", id: "134085" }],
  "istanbul": [{ name: "Galatasaray", id: "133804" }],
  "moscow": [{ name: "Spartak Moscow", id: "134097" }],
  "lyon": [{ name: "Lyon", id: "133713" }],
  "belo-horizonte": [{ name: "Atlético Mineiro", id: "134299" }],
  "porto-alegre": [{ name: "Grêmio", id: "134288" }],
  "fortaleza": [{ name: "Fortaleza", id: "136186" }],
  "recife": [{ name: "Sport Recife", id: "136250" }],
  "curitiba": [{ name: "Athletico Paranaense", id: "134297" }],
  "montevideo": [{ name: "Peñarol", id: "135369" }],
  "santiago": [{ name: "Universidad de Chile", id: "137736" }],
  "lima": [{ name: "Universitario", id: "138329" }],
  "bogota": [{ name: "Millonarios", id: "137617" }],
  "quito": [{ name: "LDU Quito", id: "138227" }],
  "guayaquil": [{ name: "Barcelona SC", id: "138159" }],
  "caracas": [{ name: "Caracas", id: "137631" }],
  "guadalajara": [{ name: "CD Guadalajara", id: "134206" }],
  "monterrey": [{ name: "Monterrey", id: "134198" }],
  "montreal": [{ name: "CF Montréal", id: "134150" }],
  "vancouver": [{ name: "Vancouver Whitecaps", id: "134147" }],
  "los-angeles": [{ name: "LA Galaxy", id: "134153" }],
  "chicago": [{ name: "Chicago Fire", id: "134154" }],
  "atlanta": [{ name: "Atlanta United", id: "135851" }],
  "seattle": [{ name: "Seattle Sounders", id: "134149" }],
  "houston": [{ name: "Houston Dynamo", id: "134144" }],
  "dallas": [{ name: "FC Dallas", id: "134146" }],
  "philadelphia": [{ name: "Philadelphia Union", id: "134142" }],
  "washington-dc": [{ name: "DC United", id: "134145" }],
  "denver": [{ name: "Colorado Rapids", id: "134794" }],
  "minneapolis": [{ name: "Minnesota United", id: "135852" }],
  "phoenix": [{ name: "Phoenix Rising", id: "138882" }],
  "boston": [{ name: "New England Revolution", id: "134159" }],
  "san-francisco": [{ name: "San Francisco 49ers", id: "134948" }],
  "san-diego": [{ name: "San Diego Padres", id: "135278" }],
  "johannesburg": [{ name: "Kaizer Chiefs", id: "139474" }],
  "cape-town": [{ name: "Cape Town City", id: "139481" }],
  "nairobi": [{ name: "Gor Mahia", id: "139253" }],
  "accra": [{ name: "Hearts of Oak", id: "141199" }],
  "casablanca": [{ name: "Raja Casablanca", id: "136404" }],
  "algiers": [{ name: "USM Alger", id: "139096" }],
  "tunis": [{ name: "Espérance de Tunis", id: "137650" }],
  "addis-ababa": [{ name: "Kidus Giorgis", id: "141030" }],
  "dar-es-salaam": [{ name: "Simba", id: "139753" }],
  "kinshasa": [{ name: "Vita Club", id: "139093" }],
  "tel-aviv": [{ name: "Maccabi Tel Aviv", id: "134315" }],
  "riyadh": [{ name: "Al-Hilal", id: "136013" }],
  "jeddah": [{ name: "Al-Ittihad", id: "136018" }],
  "doha": [{ name: "Al-Sadd", id: "137648" }],
  "abu-dhabi": [{ name: "Al Jazira", id: "137830" }],
  "dubai": [{ name: "Shabab Al-Ahli Dubai", id: "137828" }],
  "amman": [{ name: "Al-Faisaly Amman", id: "139529" }],
  "beirut": [{ name: "Al Ansar", id: "139535" }],
  "kuwait-city": [{ name: "Kuwait SC", id: "139510" }],
  "baghdad": [{ name: "Al-Zawraa", id: "140375" }],
  "tehran": [{ name: "Persepolis", id: "139013" }],
  "dhaka": [{ name: "Abahani Ltd Dhaka", id: "139506" }],
  "kuala-lumpur": [{ name: "Kuala Lumpur City", id: "139324" }],
  "jakarta": [{ name: "Persija Jakarta", id: "139357" }],
  "hanoi": [{ name: "Hà Nội", id: "139496" }],
  "chengdu": [{ name: "Chengdu Rongcheng", id: "139748" }],
  "wuhan": [{ name: "Wuhan Three Towns", id: "141328" }],
  "tianjin": [{ name: "Tianjin Jinmen Tiger", id: "134646" }],
  "beijing": [{ name: "Beijing Guoan", id: "134635" }],
  "busan": [{ name: "Busan IPark", id: "138106" }],
  "nagoya": [{ name: "Nagoya Grampus", id: "137710" }],
  "fukuoka": [{ name: "Avispa Fukuoka", id: "139882" }],
  "sapporo": [{ name: "Hokkaido Consadole Sapporo", id: "137706" }],
  "osaka": [{ name: "Cerezo Osaka", id: "137703" }],
  "yangon": [{ name: "Yangon United", id: "139512" }],
  "perth": [{ name: "Perth Glory", id: "134481" }],
  "adelaide": [{ name: "Adelaide United", id: "134472" }],
  "brisbane": [{ name: "Brisbane Roar", id: "134476" }],
  "melbourne": [{ name: "Melbourne Victory", id: "134477" }],
  "auckland": [{ name: "Auckland FC", id: "149411" }],
  "kolkata": [{ name: "Kolkata Knight Riders", id: "135794" }],
  "bangalore": [{ name: "Royal Challengers Bangalore", id: "135796" }],
  "hyderabad": [{ name: "Sunrisers Hyderabad", id: "135797" }],
  "chennai": [{ name: "Chennai Super Kings", id: "135800" }],
  "lahore": [{ name: "Lahore Qalandars", id: "142104" }],
  "karachi": [{ name: "Karachi Kings", id: "142103" }],
  "miami": [{ name: "Inter Miami", id: "137699" }],
  "las-vegas": [{ name: "Vegas Golden Knights", id: "135913" }],
  "lagos": [{ name: "Sporting Lagos", id: "148153" }],
  "ankara": [{ name: "Gençlerbirliği", id: "133798" }],
  "budapest": [{ name: "Ferencváros", id: "134620" }],
  "rotterdam": [{ name: "Feyenoord", id: "133758" }],
  "krakow": [{ name: "Wisła Kraków", id: "135303" }],
  "yokohama": [{ name: "Yokohama F Marinos", id: "137719" }],
  "kobe": [{ name: "Vissel Kobe", id: "137717" }],
  "salvador": [{ name: "Bahia", id: "134293" }],
  "new-orleans": [{ name: "New Orleans Saints", id: "134944" }],
  "bordeaux": [{ name: "Bordeaux", id: "133716" }],
  "jerusalem": [{ name: "Beitar Jerusalem", id: "135992" }],
  "marrakech": [{ name: "Kawkab Marrakech", id: "136407" }],
  "valparaiso": [{ name: "Santiago Wanderers", id: "137738" }],
  "mombasa": [{ name: "Bandari", id: "139248" }],
  "florence": [{ name: "Fiorentina", id: "133674" }],
  "venice": [{ name: "Venezia", id: "134234" }],
  "cordoba": [{ name: "Córdoba", id: "134627" }],
  "gdansk": [{ name: "Lechia Gdańsk", id: "135299" }],
  "ljubljana": [{ name: "Olimpija Ljubljana", id: "134033" }],
  "hiroshima": [{ name: "Sanfrecce Hiroshima", id: "137713" }],
  "sendai": [{ name: "Vegalta Sendai", id: "137718" }],
  "kyoto": [{ name: "Kyoto Sanga", id: "139888" }],
  "ho-chi-minh": [{ name: "Hồ Chí Minh City", id: "142842" }],
  "kathmandu": [{ name: "Kathmandu Gurkhas", id: "150074" }],
  "colombo": [{ name: "Colombo Kaps", id: "144882" }],
  "jaipur": [{ name: "Rajasthan Royals", id: "135801" }],
  "gold-coast": [{ name: "Gold Coast Titans", id: "135194" }],
  "manila": [{ name: "Manila Digger", id: "152130" }],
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

async function resolveTeamId(teamName: string): Promise<string | null> {
  const url = `https://www.thesportsdb.com/api/v1/json/${SPORTSDB_KEY}/searchteams.php?t=${encodeURIComponent(teamName)}`;
  await pace();
  const response = await fetch(url, { headers: { "User-Agent": "glo-temp.com/1.0 (+https://glo-temp.com)" } });
  if (!response.ok) {
    return null;
  }
  const data = await response.json().catch(() => null);
  const id = data?.teams?.[0]?.idTeam ?? null;
  return id;
}

async function fetchSportData(city: string, teams: Array<{ name: string; id: string }>) {
  try {
    let eventCount = 0;
    let teamsResolved = 0;

    for (const team of teams) {
      const teamId = team.id;
      const url = `https://www.thesportsdb.com/api/v1/json/${SPORTSDB_KEY}/eventslast.php?id=${teamId}`;
      let response: Response | null = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        await pace();
        response = await fetch(url, { headers: { "User-Agent": "glo-temp.com/1.0 (+https://glo-temp.com)" } });
        if (response.status !== 429) break;
        const retryAfter = Number(response.headers.get("retry-after"));
        const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 12_000) : 6_000;
        await response.body?.cancel();
        await new Promise((r) => setTimeout(r, waitMs));
        response = null;
      }
      if (!response) {
        continue;
      }
      if (!response.ok) {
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
    return false;
  }
  return true;
}

const RUN_BUDGET_MS = 95_000;
const MAX_CHAIN_DEPTH = 8;

async function oldestSportFetch(): Promise<Map<string, number>> {
  const latest = new Map<string, number>();
  const { data, error } = await supabase
    .from("readings")
    .select("city_slug,fetched_at")
    .eq("vertical", "sport")
    .eq("source", "sportsdb")
    .order("fetched_at", { ascending: false })
    .limit(1000);
  if (error) {
    console.error(`[sportsdb-sport] could not read previous sport rows: ${error.message}`);
    return latest;
  }
  for (const row of data ?? []) {
    if (!latest.has(row.city_slug)) latest.set(row.city_slug, Date.parse(row.fetched_at) || 0);
  }
  return latest;
}

function chainNext(done: string[], depth: number) {
  const url = `${SUPABASE_URL}/functions/v1/sportsdb-sport`;
  const p = fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY ?? ""}`,
    },
    body: JSON.stringify({ sports_continue: true, done, depth }),
  }).then((r) => r.text()).catch((e) => console.error(`[sportsdb-sport] chain failed: ${e}`));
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

  try {
    const started = Date.now();
    const body = await req.json().catch(() => ({}));
    const done = new Set<string>(Array.isArray(body?.done) ? body.done.filter((s: unknown) => typeof s === "string") : []);
    const depth = Number(body?.depth) || 0;
    const continuing = body?.sports_continue === true;

    // A follow-up run starts after the free key's rate-limit window has
    // had time to clear. The first run starts immediately.
    if (continuing) await new Promise((r) => setTimeout(r, 45_000));

    const latest = await oldestSportFetch();
    const ordered = Object.entries(cityTeams)
      .filter(([city]) => !done.has(city))
      .sort((a, b) => (latest.get(a[0]) ?? 0) - (latest.get(b[0]) ?? 0));

    let rowsWritten = 0;
    let citiesProcessed = 0;
    const attempted: string[] = [];
    let stoppedForTime = false;

    for (const [city, teams] of ordered) {
      if (Date.now() - started > RUN_BUDGET_MS) { stoppedForTime = true; break; }
      const result = await fetchSportData(city, teams);
      attempted.push(city);
      done.add(city);
      if (!result) continue;
      const ok = await insertReading(city, "major_events", result.major_events, "Major sporting events, recent", result.confidence);
      if (ok) { rowsWritten++; citiesProcessed++; }
    }

    const remaining = Object.keys(cityTeams).filter((city) => !done.has(city));
    const chained = remaining.length > 0 && depth < MAX_CHAIN_DEPTH;
    if (chained) chainNext([...done], depth + 1);

    console.log(`[sportsdb-sport] wrote ${rowsWritten} row(s) across ${citiesProcessed} cities; remaining ${remaining.length}; chained ${chained}; stoppedForTime ${stoppedForTime}`);

    return new Response(
      JSON.stringify({
        success: true,
        rows: rowsWritten,
        cities: citiesProcessed,
        attempted,
        remaining,
        chained,
      }),
      { headers: { "Content-Type": "application/json" }, status: 200 }
    );
  } catch (error) {
    console.error("[sportsdb-sport] fatal error:", error);
    return new Response(JSON.stringify({ success: false, error: (error as Error).message }), {
      headers: { "Content-Type": "application/json" }, status: 500,
    });
  }
});
