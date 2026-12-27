// Global attention boards: Most Watched (real Wikipedia pageviews, RPC
// most_watched_cities) and Currently Spiking (real edit-activity, RPC
// spiking_cities). Both read pre-aggregated results server-side rather
// than pulling raw rows for 300 cities into the browser.
(function () {
  const SUPABASE_URL = 'https://hnysztednzqfzbmiqqgl.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_AV3IDw0gfEnwf4ZSTYQPRQ_tzDogHi_';
  const TIMEOUT_MS = 5000;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  async function callRPC(fn, args) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        signal: ctl.signal,
        headers: {
          apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json', Accept: 'application/json',
        },
        body: JSON.stringify(args || {}),
      });
      if (!resp.ok) return null;
      return await resp.json();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function mountMostWatched() {
    const host = document.getElementById('most-watched-list');
    if (!host) return;
    const rows = await callRPC('most_watched_cities', { p_limit: 20 });
    if (!rows) {
      host.innerHTML = `<p class="empty-recruit"><strong>Attention data is unavailable right now.</strong><br>
        <span class="empty-cta">Please check back shortly.</span></p>`;
      return;
    }
    if (!rows.length) {
      host.innerHTML = `<p class="empty-recruit"><strong>No city has a full week of pageview history stored yet.</strong><br>
        <span class="empty-cta">Check back once the attention collector has run.</span></p>`;
      return;
    }
    host.innerHTML = rows.map((r, i) => `
      <a class="mover-row" href="/cities/${esc(r.city_slug)}.html">
        <span class="mover-rank">${i + 1}</span>
        <span class="mover-city">${esc(r.name)}</span>
        <span class="mover-country">${esc(r.country)}</span>
        <span class="mover-delta">${Number(r.total_views).toLocaleString()} views</span>
      </a>`).join('');
  }

  async function getRows(path) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      const resp = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
        signal: ctl.signal,
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, Accept: 'application/json' },
      });
      if (!resp.ok) return null;
      return await resp.json();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  // The spiking_cities RPC scans the whole edit log and now times out.
  // Read the same answer in two small steps instead: recent spikes (served
  // by the partial spike index), then keep only cities whose latest check
  // is still that spike.
  async function fetchSpiking(limit) {
    const since = new Date(Date.now() - 6 * 3600000).toISOString();
    const spikes = await getRows(`city_edit_activity?select=city_slug,checked_at,revisions_1h,baseline_avg,city_points(name,country)` +
      `&is_spike=eq.true&checked_at=gte.${encodeURIComponent(since)}&order=checked_at.desc&limit=200`);
    if (!spikes) return null;
    const latestSpike = new Map();
    spikes.forEach((r) => { if (!latestSpike.has(r.city_slug)) latestSpike.set(r.city_slug, r); });
    if (!latestSpike.size) return [];
    const slugs = [...latestSpike.keys()];
    const oldest = spikes[spikes.length - 1].checked_at;
    const checks = await getRows(`city_edit_activity?select=city_slug,checked_at,is_spike` +
      `&city_slug=in.(${slugs.map(encodeURIComponent).join(',')})&checked_at=gte.${encodeURIComponent(oldest)}&order=checked_at.desc&limit=1000`);
    if (!checks) return null;
    const latest = new Map();
    checks.forEach((r) => { if (!latest.has(r.city_slug)) latest.set(r.city_slug, r); });
    return slugs.filter((s) => latest.get(s) && latest.get(s).is_spike).slice(0, limit).map((s) => {
      const r = latestSpike.get(s);
      const cp = r.city_points || {};
      return { city_slug: s, name: cp.name || s, country: cp.country || '', revisions_1h: r.revisions_1h, baseline_avg: r.baseline_avg };
    });
  }

  async function mountSpiking() {
    const host = document.getElementById('spiking-list');
    if (!host) return;
    const rows = await fetchSpiking(20);
    if (!rows) {
      host.innerHTML = `<p class="empty-recruit"><strong>Spike activity is unavailable right now.</strong><br>
        <span class="empty-cta">Please check back shortly.</span></p>`;
      return;
    }
    if (!rows.length) {
      host.innerHTML = `<p class="empty-recruit"><strong>Nothing is spiking right now.</strong><br>
        <span class="empty-cta">Every city's Wikipedia edit rate is within its own normal range.</span></p>`;
      return;
    }
    host.innerHTML = rows.map((r, i) => `
      <a class="mover-row attn-spike-row" href="/cities/${esc(r.city_slug)}.html">
        <span class="mover-rank">${i + 1}</span>
        <span class="mover-city">${esc(r.name)}</span>
        <span class="mover-country">${esc(r.country)}</span>
        <span class="mover-delta">${r.revisions_1h} edits/hr<span class="attn-spike-detail">baseline ${Number(r.baseline_avg).toFixed(1)}</span></span>
      </a>`).join('');
  }

  function mount() {
    mountMostWatched();
    mountSpiking();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
