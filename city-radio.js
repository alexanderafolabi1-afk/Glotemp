// Glotemp x Radio Browser: real, live local radio stations per city,
// sourced from the free, keyless Radio Browser API (community-run,
// CORS-enabled for browser use). Fetched client-side, per visitor,
// never stored -- same pattern as city-wiki.js and city-worldbank.js.
// Radio Browser has no per-city index, so this searches by the city's
// real coordinates (already in cities-data.js) within a radius, the
// same approach Radio Browser's own official apps use for "nearby
// stations."
//
// Every request asks the API itself for is_https=true and lastcheckok=1,
// so only streams that can play on this https:// page and passed their
// last reachability check come back. If a city has nothing geotagged
// nearby, the search widens, then falls back to the country's stations
// (looked up by ISO code, which is reliable where a country name is not:
// "DRC" or "UK" match nothing in Radio Browser's country index).
(function () {
  const SERVERS = [
    'https://de1.api.radio-browser.info',
    'https://de2.api.radio-browser.info',
    'https://at1.api.radio-browser.info',
    'https://nl1.api.radio-browser.info',
    'https://all.api.radio-browser.info',
  ];

  const MIN_STATIONS = 3;
  const FETCH_TIMEOUT_MS = 7000;
  const PLAY_TIMEOUT_MS = 12000;

  function escapeHTML(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  async function fetchJSON(pathQuery) {
    for (const base of SERVERS) {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS) : null;
      try {
        const resp = await fetch(base + pathQuery, {
          headers: { Accept: 'application/json' },
          signal: ctrl ? ctrl.signal : undefined,
        });
        if (resp.ok) {
          const data = await resp.json();
          if (Array.isArray(data) || (data && typeof data === 'object')) return data;
        }
      } catch (e) { /* try next mirror */ }
      finally { if (timer) clearTimeout(timer); }
    }
    return null;
  }

  function httpsOnly(stations) {
    return (Array.isArray(stations) ? stations : []).filter((s) =>
      /^https:/i.test(s.url_resolved || s.url || '') &&
      // HLS playlists in .m3u8 only play natively in Safari; Chrome and
      // Firefox cannot play them without a library, so keep them only
      // where the browser says it can.
      (canPlayHls() || !/\.m3u8(\?|$)/i.test(s.url_resolved || s.url || ''))
    );
  }

  let hlsSupport = null;
  function canPlayHls() {
    if (hlsSupport !== null) return hlsSupport;
    try {
      const a = document.createElement('audio');
      hlsSupport = !!(a.canPlayType('application/vnd.apple.mpegurl') || a.canPlayType('application/x-mpegURL'));
    } catch (e) { hlsSupport = false; }
    return hlsSupport;
  }

  function cityRecord(citySlug, cityName, lat, lon) {
    const list = (typeof window !== 'undefined' && window.CITIES_DATA) || [];
    if (citySlug) {
      const c = list.find((x) => x.slug === citySlug);
      if (c) return c;
    }
    return list.find((x) => x.name === cityName && Math.abs((x.lat || 0) - lat) < 0.01) ||
      list.find((x) => Math.abs((x.lat || 0) - lat) < 0.01 && Math.abs((x.lon || 0) - lon) < 0.01) || null;
  }

  // Returns { stations, scope } where scope is 'city', 'near' or 'country'.
  async function searchStations(lat, lon, country, citySlug, cityName) {
    const base = '&is_https=true&lastcheckok=1&hidebroken=true&order=votes&reverse=true&limit=40';
    const seen = new Set();
    const out = [];
    const add = (list) => {
      for (const s of httpsOnly(list)) {
        const key = (s.url_resolved || s.url || '').toLowerCase();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        out.push(s);
      }
    };

    add(await fetchJSON('/json/stations/search?geo_lat=' + lat + '&geo_long=' + lon + '&geo_distance=40000' + base));
    if (out.length >= MIN_STATIONS) return { stations: out.slice(0, 8), scope: 'city' };

    add(await fetchJSON('/json/stations/search?geo_lat=' + lat + '&geo_long=' + lon + '&geo_distance=150000' + base));
    if (out.length >= MIN_STATIONS) return { stations: out.slice(0, 8), scope: 'near' };

    const rec = cityRecord(citySlug, cityName, lat, lon);
    const iso = rec && rec.iso;
    if (iso) {
      add(await fetchJSON('/json/stations/search?countrycode=' + encodeURIComponent(iso) + base));
    }
    if (out.length < MIN_STATIONS && country) {
      add(await fetchJSON('/json/stations/search?country=' + encodeURIComponent(country) + base));
    }
    if (out.length) {
      // Some local stations were found but fewer than three: keep them in
      // front and let the country list top the picker up.
      return { stations: out.slice(0, 8), scope: out.length && iso ? 'country' : 'country' };
    }
    return { stations: [], scope: 'none' };
  }

  function stationRowHTML(station, i) {
    const name = (station.name || 'Unnamed station').trim();
    const tag = station.curated ? (station.tag || '') : (station.tags || '').split(',')[0].trim();
    return '\n      <button type="button" class="radio-station' + (station.curated ? ' radio-station-curated' : '') + '" data-idx="' + i + '" data-uuid="' + escapeHTML(station.stationuuid || '') + '">\n        <span class="radio-station-play" aria-hidden="true">&#9654;</span>\n        <span class="radio-station-name">' + escapeHTML(name) + '</span>\n        ' + (tag ? '<span class="radio-station-tag">' + escapeHTML(tag) + '</span>' : '') + '\n      </button>';
  }

  function wireStations(container, stations, cityName) {
    const audio = container.querySelector('#radio-audio');
    const nowPlaying = container.querySelector('#radio-now-playing');
    let activeUuid = null;
    let activeIdx = -1;
    // Every play attempt gets a token; anything that finishes after a
    // newer attempt started is ignored, so a slow stream cannot overwrite
    // the station the listener picked afterwards.
    let token = 0;
    const failed = new Set();

    function resetButtons() {
      container.querySelectorAll('.radio-station').forEach((b) => {
        b.classList.remove('is-playing');
        b.querySelector('.radio-station-play').innerHTML = '&#9654;';
      });
    }

    function markFailed(idx) {
      const btn = container.querySelector('.radio-station[data-idx="' + idx + '"]');
      if (btn) btn.classList.add('is-unavailable');
    }

    function waitForPlaying(myToken) {
      return new Promise((resolve, reject) => {
        let done = false;
        const cleanup = () => {
          audio.removeEventListener('playing', onPlaying);
          audio.removeEventListener('error', onError);
          clearTimeout(timer);
        };
        const onPlaying = () => { if (done) return; done = true; cleanup(); resolve(); };
        const onError = () => { if (done) return; done = true; cleanup(); reject(new Error('stream error')); };
        const timer = setTimeout(() => {
          if (done) return;
          done = true;
          cleanup();
          reject(new Error('stream timed out'));
        }, PLAY_TIMEOUT_MS);
        audio.addEventListener('playing', onPlaying);
        audio.addEventListener('error', onError);
        const p = audio.play();
        if (p && p.catch) p.catch((e) => {
          // Autoplay refusal is not a broken stream; surface it as is.
          if (e && e.name === 'NotAllowedError') { if (!done) { done = true; cleanup(); reject(e); } return; }
          if (!done) { done = true; cleanup(); reject(e); }
        });
      });
    }

    async function resolveUrl(station) {
      if (station.curated) return station.url;
      const direct = station.url_resolved || station.url;
      if (direct && /^https:/i.test(direct)) return direct;
      if (station.stationuuid) {
        const resolved = await fetchJSON('/json/url/' + encodeURIComponent(station.stationuuid));
        if (resolved && resolved.url) return resolved.url;
      }
      return direct;
    }

    // Plays stations[idx]; if it fails, walks forward through the rest of
    // the list (then wraps to the start) until one plays or all failed.
    async function play(idx, isRetry, tried) {
      const myToken = ++token;
      tried = tried || 0;
      const station = stations[idx];
      if (!station) {
        nowPlaying.textContent = 'Pick a station to listen';
        return;
      }
      const btn = container.querySelector('.radio-station[data-idx="' + idx + '"]');
      resetButtons();
      nowPlaying.textContent = (isRetry ? 'Trying ' : 'Loading ') + (station.name || 'station').trim() + '\u2026';
      if (btn) btn.classList.add('is-loading');
      try {
        const url = await resolveUrl(station);
        if (myToken !== token) return;
        if (!url || !/^https:/i.test(url)) throw new Error('no https stream url');
        try { audio.pause(); } catch (e) {}
        audio.src = url;
        await waitForPlaying(myToken);
        if (myToken !== token) return;
        activeUuid = station.stationuuid || station.url;
        activeIdx = idx;
        if (btn) {
          btn.classList.remove('is-loading');
          btn.classList.add('is-playing');
          btn.querySelector('.radio-station-play').innerHTML = '&#10074;&#10074;';
        }
        nowPlaying.textContent = 'Now playing - ' + (station.name || '').trim();
      } catch (e) {
        if (myToken !== token) return;
        if (btn) btn.classList.remove('is-loading');
        if (e && e.name === 'NotAllowedError') {
          nowPlaying.textContent = 'Tap the station again to start playback.';
          return;
        }
        failed.add(idx);
        markFailed(idx);
        const next = nextCandidate(idx);
        if (next !== -1 && tried + 1 < stations.length) {
          play(next, true, tried + 1);
          return;
        }
        activeIdx = -1;
        activeUuid = null;
        nowPlaying.textContent = 'None of the stations for ' + cityName + ' are streaming right now. Please try again later.';
      }
    }

    function nextCandidate(idx) {
      for (let step = 1; step <= stations.length; step++) {
        const j = (idx + step) % stations.length;
        if (!failed.has(j)) return j;
      }
      return -1;
    }

    audio.addEventListener('ended', () => {
      resetButtons();
      nowPlaying.textContent = 'Pick a station to listen';
      activeIdx = -1;
    });
    // A stream that drops mid-playback: move on to the next station.
    audio.addEventListener('error', () => {
      if (activeIdx < 0) return;
      const failedIdx = activeIdx;
      activeIdx = -1;
      failed.add(failedIdx);
      markFailed(failedIdx);
      const next = nextCandidate(failedIdx);
      if (next !== -1) play(next, true, 1);
      else { resetButtons(); nowPlaying.textContent = 'That stream stopped and no other station is available right now.'; }
    });

    container.querySelectorAll('.radio-station').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-idx'));
        const station = stations[idx];
        const uuid = station.stationuuid || station.url;

        if (activeUuid === uuid && !audio.paused) {
          token++;
          audio.pause();
          btn.classList.remove('is-playing');
          btn.querySelector('.radio-station-play').innerHTML = '&#9654;';
          nowPlaying.textContent = 'Paused - ' + (station.name || '').trim();
          activeUuid = null;
          return;
        }
        failed.delete(idx);
        play(idx, false, 0);
      });
    });
  }

  const loads = new WeakMap();

  async function loadRadio(cityName, lat, lon, country, citySlug) {
    const container = document.getElementById('radio-content');
    if (!container || lat == null || lon == null) return;
    const key = citySlug || cityName;
    if (loads.get(container) === key && container.querySelector('.radio-player, .radio-status')) return;
    loads.set(container, key);
    container.innerHTML = '<p class="radio-status">Tuning in&hellip;</p>';
    let stations = [];
    let scope = 'none';
    try {
      const result = await searchStations(lat, lon, country, citySlug, cityName);
      stations = result.stations;
      scope = result.scope;
    } catch (e) {
      stations = [];
    }
    if (loads.get(container) !== key) return; // another city took over this player

    let curatedUsed = 0;
    if (stations.length < MIN_STATIONS && typeof GlotempRadioCurated !== 'undefined') {
      const existingNames = new Set(stations.map((s) => (s.name || '').trim().toLowerCase()));
      const curated = GlotempRadioCurated.forCity(citySlug, country)
        .filter((s) => s && s.name && s.url && /^https:/i.test(s.url) && !existingNames.has(s.name.trim().toLowerCase()))
        .map((s) => Object.assign({}, s, { curated: true }));
      if (curated.length) {
        stations = stations.concat(curated).slice(0, 8);
        curatedUsed = curated.length;
      }
    }

    if (!stations.length) {
      container.innerHTML = '<p class="radio-status">No live stations are available for ' + escapeHTML(cityName) + ' or ' + escapeHTML(country || 'its country') + ' right now. Please check back later.</p>';
      return;
    }
    let attribution = 'Streams play directly from each station.';
    if (scope === 'near') {
      attribution = 'Stations from in and around ' + escapeHTML(cityName) + '. Streams play directly from each station.';
    } else if (scope === 'country') {
      attribution = 'Includes stations from around ' + escapeHTML(cityName) + ' and across ' + escapeHTML(country || 'the country') + ', used where no station is listed right in the city. Streams play directly from each station.';
    }
    container.innerHTML = '\n      <div class="radio-player">\n        <audio id="radio-audio" preload="none"></audio>\n        <span class="radio-now-playing" id="radio-now-playing">Pick a station to listen</span>\n      </div>\n      <div class="radio-stations">' + stations.map(stationRowHTML).join('') + '</div>\n      <p class="radio-attribution">' + attribution + (curatedUsed ? ' A marked station or two are curated picks, verified and pinned directly.' : '') + '</p>\n    ';
    wireStations(container, stations, cityName);
  }

  async function fetchTopStation(lat, lon, country, citySlug) {
    if (lat == null || lon == null) return null;
    let stations = [];
    let scope = 'none';
    try {
      const result = await searchStations(lat, lon, country, citySlug, null);
      stations = result.stations;
      scope = result.scope;
    } catch (e) { stations = []; }
    if (!stations.length && typeof GlotempRadioCurated !== 'undefined') {
      const curated = GlotempRadioCurated.forCity(citySlug, country).filter((s) => s && /^https:/i.test(s.url || ''));
      if (curated.length) return { station: Object.assign({}, curated[0], { curated: true }), near: true };
      return null;
    }
    return stations.length ? { station: stations[0], near: scope !== 'country' } : null;
  }

  // City pages call loadRadio only after their Wikipedia, World Bank and
  // campus lookups settle, which can leave the Radio section empty for a
  // long time on a slow connection. Start it here as soon as the city
  // data is present; loadRadio ignores the later duplicate call.
  function bootFromPage() {
    const container = document.getElementById('radio-content');
    if (!container || container.classList.contains('elsewhere-radio')) return;
    const m = location.pathname.match(/\/cities\/([^\/]+?)(?:\.html)?\/?$/);
    if (!m) return;
    const list = window.CITIES_DATA || [];
    const city = list.find((c) => c.slug === m[1]);
    if (!city) return;
    loadRadio(city.name, city.lat, city.lon, city.country, city.slug);
  }
  function scheduleBoot() {
    if (window.CITIES_DATA) { bootFromPage(); return; }
    let tries = 0;
    const t = setInterval(() => {
      tries++;
      if (window.CITIES_DATA) { clearInterval(t); bootFromPage(); }
      else if (tries > 100) clearInterval(t);
    }, 100);
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scheduleBoot);
    else scheduleBoot();
  }

  window.GlotempRadio = { loadRadio, fetchTopStation };
})();
