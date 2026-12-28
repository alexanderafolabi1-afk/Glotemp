// Glotemp Product Value Upgrades
// 1. "My Cities" Live Watchlist (Homepage, zero-login localStorage synced with glotemp-core.js)
// 2. Interactive "Where Should I Go?" city finder & side-by-side compare (Homepage, reads the full live city list)
// 3. "Right Now & 3-Day Window" Practical Brief + Canvas PNG Share Card (every city page)
// Strictly real data only: CITIES_DATA + Intl timezones + keyless Open-Meteo weather/air quality.
(function () {
  'use strict';
  if (window.__glotempValueUpgradesLoaded) return;
  window.__glotempValueUpgradesLoaded = true;

  (function ensureStylesheet() {
    if (document.querySelector('link[href*="glotemp-value-upgrades.css"]')) return;
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/glotemp-value-upgrades.css';
    document.head.appendChild(link);
  })();


  const WEATHER_CACHE_PREFIX = 'gt_wx_v1_';
  const WEATHER_TTL_MS = 15 * 60 * 1000;
  const WATCH_KEY = 'glotemp-watched-cities';
  const PIN_KEY = 'glotemp-pinned-city';

  const WMO_LABELS = {
    0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
    45: 'Fog', 48: 'Rime fog',
    51: 'Light drizzle', 53: 'Drizzle', 55: 'Dense drizzle',
    61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
    71: 'Light snow', 73: 'Snow', 75: 'Heavy snow',
    80: 'Rain showers', 81: 'Showers', 82: 'Heavy showers',
    95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Heavy storm'
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function getCities() {
    if (typeof CITIES_DATA !== 'undefined' && Array.isArray(CITIES_DATA)) return CITIES_DATA;
    if (Array.isArray(window.CITIES_DATA)) return window.CITIES_DATA;
    return [];
  }

  function findCity(slug) {
    return getCities().find(function (c) { return c.slug === slug; }) || null;
  }

  function getBandInfo(mood) {
    var m = typeof mood === 'number' && !isNaN(mood) ? mood : 5.0;
    // Vivid band colours: same five bands and thresholds as the rest of
    // the site, brightened so each band is recognisable at a glance.
    if (m >= 8.5) return { key: 'charged', label: 'Charged', color: '#C2299B', color2: '#C2299B', ink: '#1A0420', guidance: 'High energy and busy venues — book tables ahead and lean into the buzz.' };
    if (m >= 7.0) return { key: 'warm', label: 'Warm', color: '#D9701A', color2: '#D9701A', ink: '#2A0E00', guidance: 'Lively without feeling overwhelming — prime window for walking, dining, and exploring.' };
    if (m >= 5.0) return { key: 'equilibrium', label: 'Equilibrium', color: '#B8860B', color2: '#B8860B', ink: '#2A1E00', guidance: 'Balanced, unhurried pace — easy to get around with minimal friction.' };
    if (m >= 3.0) return { key: 'restrained', label: 'Restrained', color: '#2F6BD8', color2: '#2F6BD8', ink: '#03102E', guidance: 'Quieter than usual — good for museums, calm cafés, and uncrowded walks.' };
    return { key: 'low', label: 'Low', color: '#0E8FA3', color2: '#0E8FA3', ink: '#00202A', guidance: 'Slow and subdued — keep plans flexible and favour cosy indoor spots.' };
  }

  // Live register size, always read from the site's own city list so new
  // cities are counted automatically. Shown with "+" because the register
  // keeps growing as cities are onboarded.
  function cityCountLabel() {
    var n = getCities().length;
    return n ? (n + '+') : '300+';
  }

  function scoreOf(mood) {
    var m = typeof mood === 'number' && !isNaN(mood) ? mood : 0;
    return Math.max(0, Math.min(10, m));
  }

  // Colour-coded score ring: arc length = score out of 10, colour = band.
  function ringHTML(city, band, size) {
    var r = 26;
    var circ = 2 * Math.PI * r;
    var filled = (scoreOf(city.mood) / 10) * circ;
    return '<div class="gt-ring gt-ring--' + (size || 'md') + '" style="--band:' + band.color + ';--band2:' + band.color2 + '" role="img" aria-label="' + esc(band.label) + ' ' + scoreOf(city.mood).toFixed(1) + ' out of 10">' +
      '<svg viewBox="0 0 64 64" aria-hidden="true">' +
        '<circle class="gt-ring-track" cx="32" cy="32" r="' + r + '"></circle>' +
        '<circle class="gt-ring-arc" cx="32" cy="32" r="' + r + '" stroke-dasharray="' + filled.toFixed(2) + ' ' + circ.toFixed(2) + '"></circle>' +
      '</svg>' +
      '<span class="gt-ring-num">' + scoreOf(city.mood).toFixed(1) + '</span>' +
    '</div>';
  }

  function scoreHTML(city, band) {
    return '<span class="gt-score" style="--band:' + band.color + '"><b>' + scoreOf(city.mood).toFixed(1) + '</b><small>/10</small></span>';
  }

  function statusHTML(city, band, lt, extraAttr) {
    return '<p class="gt-status"><span class="gt-dot" style="--band:' + band.color + '" aria-hidden="true"></span>' +
      esc(band.label) + ' <span class="gt-status-sep" aria-hidden="true">·</span> ' +
      '<span' + (extraAttr || '') + '>' + esc(lt.timeStr) + ' local</span></p>';
  }

  function moreHTML(items) {
    return '<details class="gt-more"><summary aria-label="More options">More</summary><div class="gt-more-menu">' + items + '</div></details>';
  }

  function bandPillHTML(city, band) {
    return '<span class="gt-band-pill gt-band-' + band.key + '" style="--band:' + band.color + ';--band2:' + band.color2 + ';--band-ink:' + band.ink + '">' + esc(band.label) + '</span>';
  }

  // Licensed city photograph already committed in /city-media (read only,
  // never modified). If a city has no photo yet, the vivid band colour
  // field behind it stays visible instead.
  function photoHTML(city) {
    return '<img class="gt-card-photo" src="/city-media/' + encodeURIComponent(city.slug) + '/1.jpg" alt="" loading="lazy" decoding="async" onerror="this.remove()">';
  }

  function weatherKind(code) {
    if (code == null) return 'cloud';
    if (code === 0 || code === 1) return 'sun';
    if (code === 2) return 'partly';
    if (code === 3) return 'cloud';
    if (code === 45 || code === 48) return 'fog';
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
    if (code >= 95) return 'storm';
    return 'cloud';
  }

  function weatherIconHTML(code, isDay) {
    var kind = weatherKind(code);
    var sun = '<circle cx="12" cy="12" r="5" fill="#FFD23F"></circle><g stroke="#FFD23F" stroke-width="2" stroke-linecap="round"><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"></path></g>';
    var moon = '<path d="M15.5 3.5a8.5 8.5 0 1 0 5 14.8A7 7 0 0 1 15.5 3.5z" fill="#FFE9A8"></path>';
    var cloud = '<path d="M7 18h10.5a4 4 0 0 0 .4-8A6 6 0 0 0 6.3 8.6 4.6 4.6 0 0 0 7 18z" fill="#E8F1FF"></path>';
    var body;
    if (kind === 'sun') body = isDay === false ? moon : sun;
    else if (kind === 'partly') body = '<g transform="translate(-3 -3) scale(0.8)">' + (isDay === false ? moon : sun) + '</g><g transform="translate(2 3)">' + cloud + '</g>';
    else if (kind === 'cloud') body = cloud;
    else if (kind === 'fog') body = cloud + '<g stroke="#B9C7E6" stroke-width="2" stroke-linecap="round"><path d="M5 21h14M8 24h9"></path></g>';
    else if (kind === 'rain') body = cloud + '<g stroke="#4FC3FF" stroke-width="2.2" stroke-linecap="round"><path d="M8 20l-1.2 3M13 20l-1.2 3M18 20l-1.2 3"></path></g>';
    else if (kind === 'snow') body = cloud + '<g fill="#FFFFFF"><circle cx="8" cy="21.5" r="1.4"></circle><circle cx="12.5" cy="22.5" r="1.4"></circle><circle cx="17" cy="21.5" r="1.4"></circle></g>';
    else body = cloud + '<path d="M12.5 18.5l-3 4.5h3l-1.5 3.5 4.5-5.5h-3z" fill="#FFE14D"></path>';
    return '<svg class="gt-wx-icon gt-wx-' + kind + '" viewBox="0 0 24 26" aria-hidden="true" focusable="false">' + body + '</svg>';
  }

  function getWatched() {
    if (typeof window.getWatchedCities === 'function') return window.getWatchedCities().slice();
    try { return JSON.parse(localStorage.getItem(WATCH_KEY) || '[]'); } catch (e) { return []; }
  }

  function isWatchedCity(slug) {
    return getWatched().indexOf(slug) !== -1;
  }

  function toggleWatchCity(slug) {
    if (typeof window.toggleWatch === 'function') return window.toggleWatch(slug);
    var list = getWatched();
    var idx = list.indexOf(slug);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(slug);
    try { localStorage.setItem(WATCH_KEY, JSON.stringify(list)); } catch (e) {}
    document.dispatchEvent(new CustomEvent('glotemp:watch-changed', { detail: { slug: slug, watching: idx < 0 } }));
    return idx < 0;
  }

  function getPinned() {
    if (typeof window.getPinnedCity === 'function') return window.getPinnedCity();
    try { return localStorage.getItem(PIN_KEY) || null; } catch (e) { return null; }
  }

  function setPinned(slug) {
    if (typeof window.setPinnedCity === 'function') return window.setPinnedCity(slug);
    try { localStorage.setItem(PIN_KEY, slug); } catch (e) {}
    document.dispatchEvent(new CustomEvent('glotemp:city-pinned', { detail: { slug: slug } }));
  }

  function getLocalTimeInfo(tz) {
    try {
      var now = new Date();
      var timeStr = new Intl.DateTimeFormat('en-GB', {
        timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false
      }).format(now);
      var dayStr = new Intl.DateTimeFormat('en-GB', {
        timeZone: tz, weekday: 'short'
      }).format(now);
      var hour = parseInt(timeStr.split(':')[0], 10);
      var phase = 'Daytime';
      if (hour >= 5 && hour < 11) phase = 'Morning';
      else if (hour >= 11 && hour < 17) phase = 'Afternoon';
      else if (hour >= 17 && hour < 23) phase = 'Evening';
      else phase = 'Late night';
      return { timeStr: timeStr, dayStr: dayStr, hour: hour, phase: phase };
    } catch (e) {
      return { timeStr: '--:--', dayStr: '', hour: 12, phase: 'Local time' };
    }
  }

  function formatPop(pop) {
    if (!pop || isNaN(pop)) return '—';
    if (pop >= 1000000) return (pop / 1000000).toFixed(1) + 'M';
    if (pop >= 1000) return Math.round(pop / 1000) + 'K';
    return String(pop);
  }

  function getCachedWeather(slug) {
    try {
      var raw = sessionStorage.getItem(WEATHER_CACHE_PREFIX + slug);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (Date.now() - parsed.ts > WEATHER_TTL_MS) return null;
      return parsed.data;
    } catch (e) { return null; }
  }

  function setCachedWeather(slug, data) {
    try {
      sessionStorage.setItem(WEATHER_CACHE_PREFIX + slug, JSON.stringify({ ts: Date.now(), data: data }));
    } catch (e) {}
  }

  async function fetchCityWeather(city, includeForecast) {
    if (!city || typeof city.lat !== 'number' || typeof city.lon !== 'number') return null;
    var cacheKey = city.slug + (includeForecast ? '_3d' : '_now');
    var cached = getCachedWeather(cacheKey);
    if (cached) return cached;

    try {
      var ctl = new AbortController();
      var timer = setTimeout(function () { ctl.abort(); }, 6500);
      var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + city.lat + '&longitude=' + city.lon +
        '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day' +
        (includeForecast ? '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=3' : '') +
        '&timezone=auto';
      var resp = await fetch(url, { signal: ctl.signal });
      clearTimeout(timer);
      if (!resp.ok) return null;
      var json = await resp.json();
      var cur = json.current || {};
      var result = {
        temp: typeof cur.temperature_2m === 'number' ? Math.round(cur.temperature_2m) : null,
        feelsLike: typeof cur.apparent_temperature === 'number' ? Math.round(cur.apparent_temperature) : null,
        code: cur.weather_code,
        label: WMO_LABELS[cur.weather_code] || 'Current conditions',
        wind: typeof cur.wind_speed_10m === 'number' ? Math.round(cur.wind_speed_10m) : null,
        isDay: cur.is_day === 1,
        daily: null
      };
      if (includeForecast && json.daily && Array.isArray(json.daily.time)) {
        result.daily = json.daily.time.map(function (dateStr, i) {
          return {
            date: dateStr,
            max: Math.round(json.daily.temperature_2m_max[i]),
            min: Math.round(json.daily.temperature_2m_min[i]),
            rain: json.daily.precipitation_probability_max ? json.daily.precipitation_probability_max[i] : null,
            code: json.daily.weather_code[i],
            label: WMO_LABELS[json.daily.weather_code[i]] || 'Mixed'
          };
        });
      }
      setCachedWeather(cacheKey, result);
      return result;
    } catch (e) {
      return null;
    }
  }

  async function fetchCityAir(city) {
    if (!city || typeof city.lat !== 'number') return null;
    var cached = getCachedWeather(city.slug + '_aqi');
    if (cached) return cached;
    try {
      var ctl = new AbortController();
      var timer = setTimeout(function () { ctl.abort(); }, 5000);
      var url = 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=' + city.lat + '&longitude=' + city.lon + '&current=us_aqi';
      var resp = await fetch(url, { signal: ctl.signal });
      clearTimeout(timer);
      if (!resp.ok) return null;
      var json = await resp.json();
      var aqi = json.current && typeof json.current.us_aqi === 'number' ? Math.round(json.current.us_aqi) : null;
      if (aqi == null) return null;
      var word = aqi <= 50 ? 'Good clarity' : aqi <= 100 ? 'Moderate air' : aqi <= 150 ? 'Hazy air' : 'Heavy air';
      var data = { aqi: aqi, word: word };
      setCachedWeather(city.slug + '_aqi', data);
      return data;
    } catch (e) { return null; }
  }

  function guessNearestCityByTz() {
    try {
      var tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (!tz) return null;
      var cities = getCities();
      return cities.find(function (c) { return c.timezone === tz; }) || null;
    } catch (e) { return null; }
  }

  // =========================================================================
  // UPGRADE 1: "MY CITIES" LIVE WATCHLIST (HOMEPAGE)
  // =========================================================================
  function initMyCitiesWatchlist() {
    var root = document.getElementById('my-cities-section');
    if (!root) return;
    var cities = getCities();
    if (!cities.length) return;

    var grid = document.getElementById('my-cities-grid');
    var emptyState = document.getElementById('my-cities-empty');
    var searchInput = document.getElementById('my-cities-add-input');
    var suggestionsBox = document.getElementById('my-cities-suggestions');
    var countBadge = document.getElementById('my-cities-count');

    function renderWatchlist() {
      var watched = getWatched();
      var pinned = getPinned();
      // Keep pinned city first if it is watched
      watched.sort(function (a, b) {
        if (a === pinned) return -1;
        if (b === pinned) return 1;
        return 0;
      });

      if (countBadge) {
        countBadge.textContent = '';
        countBadge.hidden = true;
      }

      if (!watched.length) {
        grid.innerHTML = '';
        grid.hidden = true;
        emptyState.hidden = false;

        var near = guessNearestCityByTz();
        var starterSlugs = [];
        if (near) starterSlugs.push(near.slug);
        // Suggestions come from the live city list itself (best-ranked
        // first), never a fixed list, so newly onboarded cities can appear.
        cities.slice().sort(function (a, b) { return (a.rank || 1e9) - (b.rank || 1e9); }).forEach(function (c) {
          if (starterSlugs.length < 5 && starterSlugs.indexOf(c.slug) === -1) starterSlugs.push(c.slug);
        });

        var pillsWrap = document.getElementById('my-cities-starter-pills');
        if (pillsWrap) {
          pillsWrap.innerHTML = starterSlugs.map(function (slug) {
            var c = findCity(slug);
            return '<button type="button" class="gt-starter-pill" data-add-city="' + esc(slug) + '">+ ' + esc(c.name) + '</button>';
          }).join('');
        }
        return;
      }

      emptyState.hidden = true;
      grid.hidden = false;

      var cardsHtml = watched.map(function (slug) {
        var c = findCity(slug);
        if (!c) return '';
        var band = getBandInfo(c.mood);
        var lt = getLocalTimeInfo(c.timezone);
        var isPin = pinned === c.slug;
        return (
          '<article class="gt-watch-card" data-watch-slug="' + esc(c.slug) + '">' +
            '<a class="gt-card-main" href="/cities/' + esc(c.slug) + '.html">' +
              '<span class="gt-card-text">' +
                '<span class="gt-watch-name">' + esc(c.name) + (isPin ? ' <small class="gt-home-tag">Home</small>' : '') + '</span>' +
                statusHTML(c, band, lt, ' data-live-clock="' + esc(c.timezone) + '"') +
              '</span>' +
              scoreHTML(c, band) +
            '</a>' +
            moreHTML(
              '<button type="button" data-pin-city="' + esc(c.slug) + '">' + (isPin ? 'Home city' : 'Make home city') + '</button>' +
              '<button type="button" data-compare-add="' + esc(c.slug) + '">Compare</button>' +
              '<button type="button" data-remove-city="' + esc(c.slug) + '">Remove</button>'
            ) +
          '</article>'
        );
      }).join('');

      grid.innerHTML = cardsHtml;

      // Hydrate live weather for each watched city
      watched.forEach(function (slug) {
        var c = findCity(slug);
        if (!c) return;
        fetchCityWeather(c, false).then(function (wx) {
          var slot = grid.querySelector('[data-wx-slug="' + slug + '"]');
          if (!slot) return;
          if (!wx || wx.temp == null) {
            slot.textContent = c.region;
          } else {
            slot.innerHTML = weatherIconHTML(wx.code, wx.isDay) + '<span>' + wx.temp + '°C · ' + esc(wx.label) + '</span>';
          }
        });
      });
    }

    root.addEventListener('click', function (e) {
      var addBtn = e.target.closest('[data-add-city]');
      if (addBtn) {
        var slug = addBtn.getAttribute('data-add-city');
        if (!isWatchedCity(slug)) toggleWatchCity(slug);
        if (searchInput) searchInput.value = '';
        if (suggestionsBox) suggestionsBox.hidden = true;
        renderWatchlist();
        return;
      }
      var remBtn = e.target.closest('[data-remove-city]');
      if (remBtn) {
        toggleWatchCity(remBtn.getAttribute('data-remove-city'));
        renderWatchlist();
        return;
      }
      var pinBtn = e.target.closest('[data-pin-city]');
      if (pinBtn) {
        setPinned(pinBtn.getAttribute('data-pin-city'));
        renderWatchlist();
        return;
      }
      var cmpBtn = e.target.closest('[data-compare-add]');
      if (cmpBtn) {
        document.dispatchEvent(new CustomEvent('glotemp:compare-pick', { detail: { slug: cmpBtn.getAttribute('data-compare-add') } }));
        var finder = document.getElementById('city-finder-section');
        if (finder) finder.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });

    if (searchInput && suggestionsBox) {
      searchInput.addEventListener('input', function () {
        var q = searchInput.value.trim().toLowerCase();
        if (q.length < 2) {
          suggestionsBox.hidden = true;
          suggestionsBox.innerHTML = '';
          return;
        }
        var matches = cities.filter(function (c) {
          return c.name.toLowerCase().indexOf(q) !== -1 || c.country.toLowerCase().indexOf(q) !== -1;
        });
        if (!matches.length) {
          suggestionsBox.hidden = true;
          return;
        }
        suggestionsBox.innerHTML = matches.map(function (c) {
          var already = isWatchedCity(c.slug);
          return '<button type="button" class="gt-suggest-item" data-add-city="' + esc(c.slug) + '">' +
            '<span><strong>' + esc(c.name) + '</strong> <small>' + esc(c.country) + '</small></span>' +
            '<span class="gt-suggest-meta">' + (already ? 'Saved' : '+ Add') + '</span>' +
          '</button>';
        }).join('');
        suggestionsBox.hidden = false;
      });
      document.addEventListener('click', function (e) {
        if (!root.contains(e.target)) suggestionsBox.hidden = true;
      });
    }

    document.addEventListener('glotemp:watch-changed', renderWatchlist);
    document.addEventListener('glotemp:city-pinned', renderWatchlist);
    renderWatchlist();

    // Update live clocks every 60 seconds
    setInterval(function () {
      root.querySelectorAll('[data-live-clock]').forEach(function (el) {
        var tz = el.getAttribute('data-live-clock');
        var lt = getLocalTimeInfo(tz);
        el.textContent = lt.dayStr + ' ' + lt.timeStr + ' · ' + lt.phase;
      });
    }, 60000);
  }

  // =========================================================================
  // UPGRADE 2: INTERACTIVE "WHERE SHOULD I GO?" CITY FINDER & COMPARE
  // =========================================================================
  function initCityFinder() {
    var root = document.getElementById('city-finder-section');
    if (!root) return;
    var cities = getCities();
    if (!cities.length) return;

    var bandSelect = document.getElementById('finder-band-pills');
    var regionSelect = document.getElementById('finder-region');
    var timeSelect = document.getElementById('finder-time');
    var searchInput = document.getElementById('finder-search');
    var resultsEl = document.getElementById('finder-results');
    var countEl = document.getElementById('finder-count');
    var compareDrawer = document.getElementById('finder-compare-drawer');

    var state = { band: 'all', region: 'all', timeWindow: 'all', query: '', limit: 9 };
    var comparePair = [];

    // Populate real regions from CITIES_DATA
    var regions = [];
    cities.forEach(function (c) {
      if (c.region && regions.indexOf(c.region) === -1) regions.push(c.region);
    });
    regions.sort();
    if (regionSelect) {
      regionSelect.innerHTML = '<option value="all">All regions (' + cityCountLabel() + ' cities)</option>' +
        regions.map(function (r) { return '<option value="' + esc(r) + '">' + esc(r) + '</option>'; }).join('');
    }

    function matchesTimeWindow(tz, win) {
      if (win === 'all') return true;
      var h = getLocalTimeInfo(tz).hour;
      if (win === 'evening') return h >= 17 && h <= 23;
      if (win === 'daytime') return h >= 9 && h < 17;
      if (win === 'morning') return h >= 6 && h < 11;
      return true;
    }

    function renderCompareDrawer() {
      if (!compareDrawer) return;
      if (!comparePair.length) {
        compareDrawer.hidden = true;
        compareDrawer.innerHTML = '';
        return;
      }
      compareDrawer.hidden = false;
      if (comparePair.length === 1) {
        var c1 = findCity(comparePair[0]);
        compareDrawer.innerHTML =
          '<div class="gt-compare-bar">' +
            '<span>Comparing <strong>' + esc(c1.name) + '</strong> — pick a second city below to compare side-by-side.</span>' +
            '<button type="button" class="gt-text-btn" data-compare-clear="1">Clear</button>' +
          '</div>';
        return;
      }

      var a = findCity(comparePair[0]);
      var b = findCity(comparePair[1]);
      if (!a || !b) return;
      var bandA = getBandInfo(a.mood), bandB = getBandInfo(b.mood);
      var ltA = getLocalTimeInfo(a.timezone), ltB = getLocalTimeInfo(b.timezone);
      var diff = (a.mood - b.mood).toFixed(1);
      var higher = a.mood === b.mood ? 'Same pulse score right now' :
        (a.mood > b.mood ? (a.name + ' is +' + Math.abs(diff) + ' higher right now') : (b.name + ' is +' + Math.abs(diff) + ' higher right now'));

      function colHtml(c, band, lt) {
        var enc = encodeURIComponent(c.name);
        return (
          '<div class="gt-compare-col">' +
            '<div class="gt-card-main">' +
              '<span class="gt-card-text">' +
                '<a href="/cities/' + esc(c.slug) + '.html" class="gt-watch-name">' + esc(c.name) + '</a>' +
                '<p class="gt-status"><span class="gt-dot" style="--band:' + band.color + '" aria-hidden="true"></span>' + esc(band.label) + ' <span class="gt-status-sep" aria-hidden="true">·</span> ' + esc(lt.timeStr) + ' local</p>' +
              '</span>' +
              scoreHTML(c, band) +
            '</div>' +
            '<p class="gt-compare-sky" data-cmp-wx="' + esc(c.slug) + '"></p>' +
          '</div>'
        );
      }

      compareDrawer.innerHTML =
        '<div class="gt-compare-panel">' +
          '<div class="gt-compare-header">' +
            '<div><h3>' + esc(a.name) + ' vs ' + esc(b.name) + '</h3><p class="gt-compare-delta">' + esc(higher) + '</p></div>' +
            '<button type="button" class="gt-text-btn" data-compare-clear="1">Close</button>' +
          '</div>' +
          '<div class="gt-compare-grid">' + colHtml(a, bandA, ltA) + colHtml(b, bandB, ltB) + '</div>' +
        '</div>';

      [a, b].forEach(function (c) {
        fetchCityWeather(c, false).then(function (wx) {
          var el = compareDrawer.querySelector('[data-cmp-wx="' + c.slug + '"]');
          if (!el) return;
          el.textContent = wx && wx.temp != null ? (wx.temp + '°C, ' + wx.label.toLowerCase()) : '';
        });
      });
    }

    function renderFinder() {
      var q = state.query.trim().toLowerCase();
      var filtered = cities.filter(function (c) {
        var b = getBandInfo(c.mood).key;
        if (state.band !== 'all' && b !== state.band) return false;
        if (state.region !== 'all' && c.region !== state.region) return false;
        if (!matchesTimeWindow(c.timezone, state.timeWindow)) return false;
        if (q && c.name.toLowerCase().indexOf(q) === -1 && c.country.toLowerCase().indexOf(q) === -1 && c.region.toLowerCase().indexOf(q) === -1) return false;
        return true;
      });

      filtered.sort(function (a, b) { return (b.mood - a.mood) || (a.rank - b.rank); });

      if (countEl) {
        countEl.textContent = filtered.length === cities.length
          ? (cityCountLabel() + ' cities to explore')
          : (filtered.length + ' of ' + cityCountLabel() + ' cities match');
      }

      if (!filtered.length) {
        resultsEl.innerHTML = '<p class="gt-finder-empty">No cities match that exact combination right now. Try broadening the band or local time filter.</p>';
        return;
      }

      var slice = filtered.slice(0, state.limit);
      var html = slice.map(function (c) {
        var band = getBandInfo(c.mood);
        var lt = getLocalTimeInfo(c.timezone);
        var watched = isWatchedCity(c.slug);
        var inCmp = comparePair.indexOf(c.slug) !== -1;
        return (
          '<article class="gt-finder-card' + (inCmp ? ' is-comparing' : '') + '">' +
            '<a class="gt-card-main" href="/cities/' + esc(c.slug) + '.html">' +
              '<span class="gt-card-text">' +
                '<span class="gt-watch-name">' + esc(c.name) + '</span>' +
                '<p class="gt-status"><span class="gt-dot" style="--band:' + band.color + '" aria-hidden="true"></span>' + esc(band.label) + ' <span class="gt-status-sep" aria-hidden="true">·</span> ' + esc(c.country) + '</p>' +
              '</span>' +
              scoreHTML(c, band) +
            '</a>' +
            moreHTML(
              '<button type="button" class="' + (inCmp ? 'is-active' : '') + '" data-finder-compare="' + esc(c.slug) + '">' + (inCmp ? 'Comparing' : 'Compare') + '</button>' +
              '<button type="button" class="' + (watched ? 'is-active' : '') + '" data-finder-watch="' + esc(c.slug) + '">' + (watched ? 'Saved' : 'Save to My Cities') + '</button>'
            ) +
          '</article>'
        );
      }).join('');

      if (filtered.length > state.limit) {
        html += '<div class="gt-finder-more-wrap"><button type="button" class="gt-mini-btn" data-finder-more="1">Show more (' + (filtered.length - state.limit) + ' remaining)</button></div>';
      }

      resultsEl.innerHTML = html;
    }

    function addToCompare(slug) {
      var idx = comparePair.indexOf(slug);
      if (idx >= 0) {
        comparePair.splice(idx, 1);
      } else {
        if (comparePair.length >= 2) comparePair.shift();
        comparePair.push(slug);
      }
      renderCompareDrawer();
      renderFinder();
    }

    if (bandSelect) {
      bandSelect.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-band]');
        if (!btn) return;
        state.band = btn.getAttribute('data-band');
        state.limit = 9;
        bandSelect.querySelectorAll('[data-band]').forEach(function (b) {
          b.classList.toggle('is-active', b === btn);
        });
        renderFinder();
      });
    }
    if (regionSelect) {
      regionSelect.addEventListener('change', function () {
        state.region = regionSelect.value;
        state.limit = 9;
        renderFinder();
      });
    }
    if (timeSelect) {
      timeSelect.addEventListener('change', function () {
        state.timeWindow = timeSelect.value;
        state.limit = 9;
        renderFinder();
      });
    }
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        state.query = searchInput.value;
        state.limit = 9;
        renderFinder();
      });
    }

    root.addEventListener('click', function (e) {
      var wBtn = e.target.closest('[data-finder-watch]');
      if (wBtn) {
        toggleWatchCity(wBtn.getAttribute('data-finder-watch'));
        renderFinder();
        return;
      }
      var cBtn = e.target.closest('[data-finder-compare]');
      if (cBtn) {
        addToCompare(cBtn.getAttribute('data-finder-compare'));
        return;
      }
      var clearBtn = e.target.closest('[data-compare-clear]');
      if (clearBtn) {
        comparePair = [];
        renderCompareDrawer();
        renderFinder();
        return;
      }
      var moreBtn = e.target.closest('[data-finder-more]');
      if (moreBtn) {
        state.limit += 12;
        renderFinder();
      }
    });

    document.addEventListener('glotemp:compare-pick', function (e) {
      if (e.detail && e.detail.slug) addToCompare(e.detail.slug);
    });
    document.addEventListener('glotemp:watch-changed', renderFinder);

    renderFinder();
  }

  // =========================================================================
  // UPGRADE 3: CITY PAGE "RIGHT NOW & 3-DAY WINDOW" BRIEF + PNG SHARE CARD
  // =========================================================================
  function detectCitySlugFromPath() {
    var p = window.location.pathname || '';
    if (p.indexOf('/cities/') !== 0) return null;
    var seg = p.slice(8);
    if (seg.slice(-5) === '.html') seg = seg.slice(0, -5);
    if (seg.slice(-1) === '/') seg = seg.slice(0, -1);
    return seg && seg.indexOf('/') === -1 ? seg : null;
  }

  function buildTimingSummary(band, lt, wx) {
    var parts = [];
    if (lt.phase === 'Evening') parts.push('Evening hours are active now — strong window for dinner, live music, and nightspots.');
    else if (lt.phase === 'Morning') parts.push('Early local hours — ideal for coffee, markets, and landmarks before peak crowds.');
    else if (lt.phase === 'Afternoon') parts.push('Midday pulse is in swing — good window for neighbourhoods, galleries, and lunch spots.');
    else parts.push('Late local hours — quieter streets, best for late-night venues or planning tomorrow.');

    if (wx && wx.daily && wx.daily[0]) {
      var today = wx.daily[0];
      if (today.rain != null && today.rain >= 55) {
        parts.push('Rain chance is ' + today.rain + '% today (' + today.min + '°–' + today.max + '°C) — favour covered markets or indoor venues.');
      } else if (wx.temp != null) {
        parts.push('Currently ' + wx.temp + '°C (' + wx.label.toLowerCase() + '), ranging ' + today.min + '°–' + today.max + '°C today.');
      }
    }
    return parts.join(' ');
  }

  function openShareCardModal(city, band, lt, wx) {
    var existing = document.getElementById('gt-share-modal');
    if (existing) existing.remove();

    var modal = document.createElement('div');
    modal.id = 'gt-share-modal';
    modal.className = 'gt-modal-backdrop';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Share city pulse card');

    var shareText = city.name + ' (' + city.country + ') on Glotemp right now: ' +
      band.label + ' ' + city.mood.toFixed(1) + '/10 · ' + lt.dayStr + ' ' + lt.timeStr +
      (wx && wx.temp != null ? (' · ' + wx.temp + '°C ' + wx.label) : '') +
      ' — https://glo-temp.com/cities/' + city.slug + '.html';

    modal.innerHTML =
      '<div class="gt-modal-card">' +
        '<div class="gt-modal-head">' +
          '<div><span class="eyebrow">Shareable snapshot</span><h3>' + esc(city.name) + ' Pulse Card</h3></div>' +
          '<button type="button" class="gt-mini-btn gt-mini-btn--ghost" id="gt-share-close" aria-label="Close">×</button>' +
        '</div>' +
        '<div class="gt-canvas-wrap"><canvas id="gt-pulse-canvas" width="1200" height="630"></canvas></div>' +
        '<div class="gt-share-preview" id="gt-share-preview" style="--band:' + band.color + '" role="img" aria-label="' + esc(city.name) + ' pulse card preview">' +
          '<p class="gt-sp-kicker">GLOTEMP &middot; LIVE CITY PULSE</p>' +
          '<div class="gt-sp-main">' +
            '<div class="gt-sp-city"><p class="gt-sp-name">' + esc(city.name) + '</p><p class="gt-sp-country">' + esc(city.country) + '</p></div>' +
            '<div class="gt-sp-score"><p class="gt-sp-num">' + scoreOf(city.mood).toFixed(1) + '</p><p class="gt-sp-band">' + esc(band.label) + ' &middot; out of 10</p></div>' +
          '</div>' +
          '<p class="gt-sp-now">' + esc(lt.dayStr + ' ' + lt.timeStr) + ' local' + (wx && wx.temp != null ? (' &middot; ' + esc(String(wx.temp)) + '&deg;C, ' + esc(wx.label.toLowerCase())) : '') + '</p>' +
          '<p class="gt-sp-guide">' + esc(band.guidance) + '</p>' +
          '<p class="gt-sp-url">glo-temp.com/cities/' + esc(city.slug) + '</p>' +
        '</div>' +
        '<div class="gt-modal-actions">' +
          '<button type="button" class="gt-mini-btn gt-mini-btn--primary" id="gt-download-card">Download PNG card</button>' +
          '<button type="button" class="gt-mini-btn" id="gt-copy-summary">Copy for WhatsApp / X</button>' +
          '<span class="gt-copy-feedback" id="gt-copy-feedback" aria-live="polite"></span>' +
        '</div>' +
      '</div>';

    document.body.appendChild(modal);

    // Draw crisp editorial pulse card on Canvas (zero external assets, instant PNG download)
    var canvas = modal.querySelector('#gt-pulse-canvas');
    var ctx = canvas.getContext('2d');
    if (ctx) {
      // Light, calm share card: warm paper background, dark text, one band-colour accent.
      ctx.fillStyle = '#FBF8F3';
      ctx.fillRect(0, 0, 1200, 630);
      ctx.fillStyle = band.color;
      ctx.fillRect(0, 0, 1200, 10);

      ctx.fillStyle = '#6B6258';
      ctx.font = '500 24px "IBM Plex Mono", monospace';
      ctx.fillText('GLOTEMP  ·  LIVE CITY PULSE', 80, 110);

      ctx.fillStyle = '#1F1B17';
      ctx.font = '600 96px "Fraunces", Georgia, serif';
      ctx.fillText(city.name, 80, 240);

      ctx.fillStyle = '#5E564D';
      ctx.font = '400 32px "Manrope", sans-serif';
      ctx.fillText(city.country, 80, 296);

      // One score, in the band colour
      ctx.textAlign = 'right';
      ctx.fillStyle = band.color;
      ctx.font = '600 150px "Fraunces", Georgia, serif';
      ctx.fillText(scoreOf(city.mood).toFixed(1), 1120, 250);
      ctx.fillStyle = '#5E564D';
      ctx.font = '500 28px "Manrope", sans-serif';
      ctx.fillText(band.label + '  ·  out of 10', 1120, 300);
      ctx.textAlign = 'left';

      ctx.strokeStyle = '#E6DFD4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(80, 360);
      ctx.lineTo(1120, 360);
      ctx.stroke();

      ctx.fillStyle = '#1F1B17';
      ctx.font = '500 32px "Manrope", sans-serif';
      var nowLine = lt.dayStr + ' ' + lt.timeStr + ' local';
      if (wx && wx.temp != null) nowLine += '    ·    ' + wx.temp + '°C, ' + wx.label.toLowerCase();
      ctx.fillText(nowLine, 80, 425);

      ctx.fillStyle = '#5E564D';
      ctx.font = '400 28px "Manrope", sans-serif';
      ctx.fillText(band.guidance, 80, 480);

      ctx.fillStyle = '#6B6258';
      ctx.font = '500 24px "IBM Plex Mono", monospace';
      ctx.fillText('glo-temp.com/cities/' + city.slug, 80, 560);
    }

    modal.querySelector('#gt-share-close').addEventListener('click', function () { modal.remove(); });
    modal.addEventListener('click', function (e) { if (e.target === modal) modal.remove(); });

    modal.querySelector('#gt-download-card').addEventListener('click', function () {
      var a = document.createElement('a');
      a.download = 'glotemp-' + city.slug + '-pulse.png';
      a.href = canvas.toDataURL('image/png');
      a.click();
    });

    modal.querySelector('#gt-copy-summary').addEventListener('click', function () {
      var fb = modal.querySelector('#gt-copy-feedback');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(shareText).then(function () {
          fb.textContent = 'Copied to clipboard';
        }).catch(function () {
          fb.textContent = 'Copy unavailable in this browser';
        });
      } else {
        fb.textContent = 'Copy unavailable in this browser';
      }
    });
  }

  function initCityPageBrief() {
    var slug = detectCitySlugFromPath();
    if (!slug) return;
    var city = findCity(slug);
    if (!city) return;

    var headerSec = document.querySelector('.city-header');
    if (!headerSec || document.getElementById('city-practical-brief')) return;

    var band = getBandInfo(city.mood);
    var lt = getLocalTimeInfo(city.timezone);
    var watched = isWatchedCity(city.slug);
    var encName = encodeURIComponent(city.name);

    var section = document.createElement('section');
    section.id = 'city-practical-brief';
    section.className = 'glass-card gt-city-brief gt-band-' + band.key;
    section.style.setProperty('--band', band.color);
    section.style.setProperty('--band2', band.color2);
    section.setAttribute('aria-label', 'Right now and 3-day window');

    section.innerHTML =
      '<div class="gt-brief-top">' +
        '<p class="eyebrow">Right now in ' + esc(city.name) + '</p>' +
        '<button type="button" class="gt-text-btn" id="gt-brief-share">Share</button>' +
      '</div>' +
      '<h2>Should you head out in ' + esc(city.name) + ' today?</h2>' +
      '<p class="gt-brief-answer" id="gt-brief-guidance">' +
        '<span class="gt-dot" style="--band:' + band.color + '" aria-hidden="true"></span>' +
        '<strong style="color:' + band.color + '">' + esc(band.label) + ' ' + scoreOf(city.mood).toFixed(1) + '</strong>' +
        '<span> — ' + esc(band.guidance) + '</span>' +
      '</p>' +
      '<p class="gt-brief-now" id="gt-brief-now"><span id="gt-brief-clock">' + esc(lt.dayStr) + ' ' + esc(lt.timeStr) + ' local</span><span id="gt-brief-wx"></span></p>' +
      '<div class="gt-forecast-strip" id="gt-forecast-strip" aria-label="3-day outlook"></div>' +
      '<div class="gt-brief-footer">' +
        '<span>Plan a visit</span>' +
        '<a href="https://booking.com/searchresults?ss=' + encName + '" target="_blank" rel="noopener noreferrer">Stays</a>' +
        '<a href="https://www.skyscanner.com/transport/flights/" target="_blank" rel="noopener noreferrer">Flights</a>' +
        '<a href="https://www.opentable.com/s?term=' + encName + '" target="_blank" rel="noopener noreferrer">Tables</a>' +
        '<button type="button" class="gt-text-btn gt-brief-save' + (watched ? ' is-active' : '') + '" id="gt-brief-watch">' + (watched ? 'Saved to My Cities' : 'Save to My Cities') + '</button>' +
      '</div>';

    headerSec.insertAdjacentElement('afterend', section);

    var liveWx = null;

    var watchBtn = section.querySelector('#gt-brief-watch');
    if (watchBtn) {
      watchBtn.addEventListener('click', function () {
        var nowWatched = toggleWatchCity(city.slug);
        watchBtn.classList.toggle('is-active', nowWatched);
        watchBtn.textContent = nowWatched ? 'Saved to My Cities' : 'Save to My Cities';
      });
    }

    var shareBtn = section.querySelector('#gt-brief-share');
    if (shareBtn) {
      shareBtn.addEventListener('click', function () {
        openShareCardModal(city, band, getLocalTimeInfo(city.timezone), liveWx);
      });
    }

    // Hydrate real 3-day Open-Meteo weather + air clarity
    Promise.all([fetchCityWeather(city, true), fetchCityAir(city)]).then(function (res) {
      var wx = res[0];
      var air = res[1];
      liveWx = wx;
      var wxEl = section.querySelector('#gt-brief-wx');
      var airEl = section.querySelector('#gt-brief-air');
      var guideEl = section.querySelector('#gt-brief-guidance');
      var strip = section.querySelector('#gt-forecast-strip');

      if (wxEl) {
        wxEl.textContent = wx && wx.temp != null ? (wx.temp + '°C, ' + wx.label.toLowerCase()) : '';
      }
      if (airEl) {
        var bits = [];
        if (wx && wx.feelsLike != null) bits.push('Feels ' + wx.feelsLike + '°C');
        if (wx && wx.wind != null) bits.push('Wind ' + wx.wind + ' km/h');
        if (air) bits.push(air.word + ' (AQI ' + air.aqi + ')');
        airEl.textContent = bits.length ? bits.join(' · ') : 'Open-Meteo live reading';
      }
      // The answer line stays to one sentence; weather is shown on the line below.
      if (strip && wx && Array.isArray(wx.daily)) {
        var labels = ['Today', 'Tomorrow', 'Day 3'];
        strip.innerHTML = wx.daily.map(function (d, i) {
          return (
            '<div class="gt-forecast-day">' +
              '<span class="gt-forecast-label">' + esc(labels[i] || d.date) + '</span>' +
              '<strong>' + d.max + '°<span class="gt-forecast-min"> / ' + d.min + '°</span></strong>' +
              '<span class="gt-forecast-cond">' + esc(d.label) + (d.rain != null && d.rain >= 30 ? ' · ' + d.rain + '% rain' : '') + '</span>' +
            '</div>'
          );
        }).join('');
      }
    });
  }

  function boot() {
    initMyCitiesWatchlist();
    initCityFinder();
    initCityPageBrief();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
