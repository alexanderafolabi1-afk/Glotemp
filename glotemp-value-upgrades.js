// Glotemp Product Value Upgrades — Editorial Travel Magazine Edition (v9)
// 1. My Cities (photo-led personal watchlist, zero-login localStorage, synced with Follow)
// 2. Where should I go right now? (300+ city photographic gallery + side-by-side spread compare)
// 3. City Page Right Now Editorial Dispatch + Collectible Photographic Postcard PNG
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

  var WATCH_KEY = 'glotemp-watched-cities';
  var PIN_KEY = 'glotemp-pinned-city';
  var WEATHER_CACHE_PREFIX = 'glotemp-wx-v1-';
  var WEATHER_TTL_MS = 25 * 60 * 1000;

  var BANDS = [
    { key: 'charged',     min: 8.5, label: 'Charged',     color: '#9E2A5B', guidance: 'High energy across the city — book dinner early and expect lively streets.' },
    { key: 'warm',        min: 7.0, label: 'Warm',        color: '#C2591A', guidance: 'Sociable, welcoming atmosphere — an easy evening to explore neighbourhoods.' },
    { key: 'equilibrium', min: 5.0, label: 'Equilibrium', color: '#9A7418', guidance: 'Balanced, unhurried pace — easy to get around with minimal friction.' },
    { key: 'restrained',  min: 3.0, label: 'Restrained',  color: '#2C5985', guidance: 'Quieter tempo — well suited to museums, cafes, and calm walks.' },
    { key: 'low',         min: 0.0, label: 'Low',         color: '#1F6E6E', guidance: 'Subdued mood — favour indoor stops or check local advisories before heading out.' }
  ];

  var WMO_LABELS = {
    0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
    45: 'Fog', 48: 'Rime fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Dense drizzle',
    61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 71: 'Light snow', 73: 'Snow',
    75: 'Heavy snow', 80: 'Rain showers', 81: 'Moderate showers', 82: 'Heavy showers',
    95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Severe storm'
  };

  // Verified local regional fallback photos (for any future 301st+ city not yet in /city-media/)
  var REGIONAL_FALLBACKS = {
    'Europe': '/city-media/paris/1.jpg',
    'Asia': '/city-media/tokyo/1.jpg',
    'North America': '/city-media/nyc/1.jpg',
    'South America': '/city-media/rio-de-janeiro/1.jpg',
    'Oceania': '/city-media/sydney/1.jpg',
    'Africa': '/city-media/cape-town/1.jpg',
    'Middle East': '/city-media/dubai/1.jpg'
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function getCities() {
    if (typeof CITIES_DATA !== 'undefined' && Array.isArray(CITIES_DATA)) return CITIES_DATA;
    if (window.CITIES_DATA && Array.isArray(window.CITIES_DATA)) return window.CITIES_DATA;
    return [];
  }

  function findCity(slug) {
    return getCities().find(function (c) { return c.slug === slug; }) || null;
  }

  function getBandInfo(mood) {
    var v = typeof mood === 'number' ? mood : 5.0;
    for (var i = 0; i < BANDS.length; i++) {
      if (v >= BANDS[i].min) return BANDS[i];
    }
    return BANDS[BANDS.length - 1];
  }

  function cityCountLabel() {
    var n = getCities().length;
    return n >= 300 ? '300+' : (n > 0 ? (n + '+') : '300+');
  }

  function scoreOf(mood) {
    var v = typeof mood === 'number' ? mood : 5.0;
    return Math.max(0, Math.min(10, v));
  }

  function primaryPhotoUrl(city) {
    return '/city-media/' + encodeURIComponent(city.slug) + '/1.jpg';
  }

  function fallbackPhotoUrl(city) {
    return REGIONAL_FALLBACKS[city.region] || '/city-media/london/1.jpg';
  }

  // Graceful client-side photo fallback for any future 301st+ city
  window.__gtPhotoFallback = function (imgEl) {
    if (!imgEl || imgEl.dataset.gtFbStep === 'done') return;
    var step = imgEl.dataset.gtFbStep || 'local';
    var name = imgEl.dataset.gtCityName || '';
    var region = imgEl.dataset.gtCityRegion || '';
    if (step === 'local' && name) {
      imgEl.dataset.gtFbStep = 'wiki';
      fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(name), { headers: { Accept: 'application/json' } })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          var src = d && d.thumbnail && d.thumbnail.source;
          if (src) {
            imgEl.src = src.replace(/\/\d+px-/, '/800px-');
          } else {
            imgEl.dataset.gtFbStep = 'done';
            imgEl.src = REGIONAL_FALLBACKS[region] || '/city-media/london/1.jpg';
          }
        })
        .catch(function () {
          imgEl.dataset.gtFbStep = 'done';
          imgEl.src = REGIONAL_FALLBACKS[region] || '/city-media/london/1.jpg';
        });
    } else {
      imgEl.dataset.gtFbStep = 'done';
      imgEl.src = REGIONAL_FALLBACKS[region] || '/city-media/london/1.jpg';
    }
  };

  function photoImgHTML(city, altSuffix, eager) {
    var alt = esc(city.name + (city.country ? ', ' + city.country : '') + (altSuffix ? ' — ' + altSuffix : ''));
    return (
      '<img class="gt-photo-img" src="' + esc(primaryPhotoUrl(city)) + '"' +
        ' alt="' + alt + '"' +
        ' loading="eager"' +
        ' decoding="sync"' +
        ' data-gt-city-name="' + esc(city.name) + '"' +
        ' data-gt-city-region="' + esc(city.region || '') + '"' +
        ' onerror="window.__gtPhotoFallback && window.__gtPhotoFallback(this)">'
    );
  }

  function scoreBlockHTML(city, band) {
    return (
      '<span class="gt-score-block" style="--band:' + band.color + '">' +
        '<span class="gt-score-num">' + scoreOf(city.mood).toFixed(1) + '</span>' +
        '<span class="gt-score-band">' + esc(band.label) + '</span>' +
      '</span>'
    );
  }

  function moreHTML(items) {
    return '<details class="gt-more"><summary>More</summary><div class="gt-more-menu">' + items + '</div></details>';
  }

  function getWatched() {
    try {
      var raw = JSON.parse(localStorage.getItem(WATCH_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(function (s) { return typeof s === 'string'; }) : [];
    } catch (e) { return []; }
  }

  function isWatchedCity(slug) {
    return getWatched().indexOf(slug) !== -1;
  }

  function toggleWatchCity(slug) {
    var list = getWatched();
    var idx = list.indexOf(slug);
    if (idx >= 0) list.splice(idx, 1);
    else list.unshift(slug);
    try { localStorage.setItem(WATCH_KEY, JSON.stringify(list)); } catch (e) {}
    document.dispatchEvent(new CustomEvent('glotemp:watch-changed', { detail: { slug: slug, watched: idx < 0, list: list } }));
    return idx < 0;
  }

  function getPinned() {
    try { return localStorage.getItem(PIN_KEY) || ''; } catch (e) { return ''; }
  }

  function setPinned(slug) {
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

    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + city.lat + '&longitude=' + city.lon +
      '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day' +
      (includeForecast ? '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=3' : '') +
      '&timezone=auto';

    try {
      var resp = await fetch(url);
      if (!resp.ok) return null;
      var json = await resp.json();
      var cur = json.current || {};
      var data = {
        temp: typeof cur.temperature_2m === 'number' ? Math.round(cur.temperature_2m) : null,
        feelsLike: typeof cur.apparent_temperature === 'number' ? Math.round(cur.apparent_temperature) : null,
        wind: typeof cur.wind_speed_10m === 'number' ? Math.round(cur.wind_speed_10m) : null,
        code: typeof cur.weather_code === 'number' ? cur.weather_code : null,
        isDay: cur.is_day === 1,
        label: WMO_LABELS[cur.weather_code] || 'Clear'
      };
      if (includeForecast && json.daily && Array.isArray(json.daily.time)) {
        data.daily = json.daily.time.slice(0, 3).map(function (dateStr, i) {
          return {
            date: dateStr,
            max: Math.round(json.daily.temperature_2m_max[i]),
            min: Math.round(json.daily.temperature_2m_min[i]),
            rain: json.daily.precipitation_probability_max ? json.daily.precipitation_probability_max[i] : null,
            code: json.daily.weather_code ? json.daily.weather_code[i] : null,
            label: WMO_LABELS[json.daily.weather_code[i]] || 'Clear'
          };
        });
      }
      setCachedWeather(cacheKey, data);
      return data;
    } catch (e) { return null; }
  }

  function guessNearestCityByTz() {
    try {
      var userTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (!userTz) return null;
      var match = getCities().find(function (c) { return c.timezone === userTz; });
      return match ? match.slug : null;
    } catch (e) { return null; }
  }

  // =========================================================================
  // UPGRADE 1: MY CITIES PHOTOGRAPHIC WATCHLIST
  // =========================================================================
  function initMyCitiesWatchlist() {
    var root = document.getElementById('my-cities-section');
    if (!root) return;

    var grid = document.getElementById('my-cities-grid');
    var emptyEl = document.getElementById('my-cities-empty');
    var addInput = document.getElementById('my-cities-add-input');
    var suggestEl = document.getElementById('my-cities-suggestions');
    var countEl = document.getElementById('my-cities-count');
    var starterEl = document.getElementById('my-cities-starter-pills');

    function renderWatchlist() {
      var slugs = getWatched();
      var pinned = getPinned();
      if (pinned && slugs.indexOf(pinned) > 0) {
        slugs = [pinned].concat(slugs.filter(function (s) { return s !== pinned; }));
      }
      var cities = slugs.map(findCity).filter(Boolean);

      if (countEl) {
        countEl.textContent = cities.length
          ? (cities.length + (cities.length === 1 ? ' saved city' : ' saved cities'))
          : 'Saved on this device';
      }

      if (!cities.length) {
        grid.hidden = true;
        emptyEl.hidden = false;
        grid.innerHTML = '';
        if (starterEl) {
          var starters = ['london', 'nyc', 'tokyo', 'dubai', 'paris', 'singapore'];
          var nearest = guessNearestCityByTz();
          if (nearest && starters.indexOf(nearest) === -1) starters.unshift(nearest);
          starterEl.innerHTML = starters.slice(0, 6).map(function (s) {
            var c = findCity(s);
            return c ? '<button type="button" class="gt-starter-pill" data-starter-slug="' + esc(c.slug) + '">+ ' + esc(c.name) + '</button>' : '';
          }).join('');
        }
        return;
      }

      emptyEl.hidden = true;
      grid.hidden = false;

      grid.innerHTML = cities.map(function (c) {
        var band = getBandInfo(c.mood);
        var lt = getLocalTimeInfo(c.timezone);
        var isHome = pinned === c.slug;
        return (
          '<article class="gt-watch-card" data-slug="' + esc(c.slug) + '">' +
            '<a class="gt-card-link" href="/cities/' + esc(c.slug) + '.html">' +
              '<span class="gt-photo-frame">' +
                photoImgHTML(c, 'city view', true) +
                (isHome ? '<span class="gt-home-flag">Home</span>' : '') +
              '</span>' +
              '<span class="gt-card-caption">' +
                '<span class="gt-card-titles">' +
                  '<span class="gt-watch-name">' + esc(c.name) + '</span>' +
                  '<p class="gt-card-sub">' + esc(c.country) + ', <span data-gt-time="' + esc(c.timezone) + '">' + esc(lt.timeStr) + '</span> local</p>' +
                '</span>' +
                scoreBlockHTML(c, band) +
              '</span>' +
            '</a>' +
            moreHTML(
              '<button type="button" data-gt-compare="' + esc(c.slug) + '">Compare</button>' +
              '<button type="button" class="' + (isHome ? 'is-active' : '') + '" data-gt-pin="' + esc(c.slug) + '">' + (isHome ? 'Home city' : 'Set as Home') + '</button>' +
              '<button type="button" data-gt-remove="' + esc(c.slug) + '">Remove</button>'
            ) +
          '</article>'
        );
      }).join('');
    }

    root.addEventListener('click', function (e) {
      var starter = e.target.closest('[data-starter-slug]');
      if (starter) {
        var s = starter.getAttribute('data-starter-slug');
        if (!isWatchedCity(s)) toggleWatchCity(s);
        if (!getPinned()) setPinned(s);
        renderWatchlist();
        return;
      }
      var rem = e.target.closest('[data-gt-remove]');
      if (rem) {
        toggleWatchCity(rem.getAttribute('data-gt-remove'));
        renderWatchlist();
        return;
      }
      var pin = e.target.closest('[data-gt-pin]');
      if (pin) {
        setPinned(pin.getAttribute('data-gt-pin'));
        renderWatchlist();
        return;
      }
      var cmp = e.target.closest('[data-gt-compare]');
      if (cmp) {
        var slug = cmp.getAttribute('data-gt-compare');
        document.dispatchEvent(new CustomEvent('glotemp:compare-pick', { detail: { slug: slug } }));
        var finder = document.getElementById('city-finder-section');
        if (finder) finder.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });

    if (addInput && suggestEl) {
      addInput.addEventListener('input', function () {
        var q = addInput.value.trim().toLowerCase();
        if (!q) { suggestEl.hidden = true; suggestEl.innerHTML = ''; return; }
        var watched = getWatched();
        var matches = getCities().filter(function (c) {
          return (c.name.toLowerCase().indexOf(q) !== -1 || c.country.toLowerCase().indexOf(q) !== -1) &&
            watched.indexOf(c.slug) === -1;
        }).slice(0, 7);

        if (!matches.length) {
          suggestEl.innerHTML = '<div class="gt-suggest-item">No matching cities left to add</div>';
          suggestEl.hidden = false;
          return;
        }
        suggestEl.innerHTML = matches.map(function (c) {
          var b = getBandInfo(c.mood);
          return '<button type="button" class="gt-suggest-item" data-add-slug="' + esc(c.slug) + '">' +
            '<span><strong>' + esc(c.name) + '</strong> <small>' + esc(c.country) + '</small></span>' +
            '<span class="gt-suggest-meta">' + scoreOf(c.mood).toFixed(1) + ' ' + esc(b.label) + '</span>' +
          '</button>';
        }).join('');
        suggestEl.hidden = false;
      });

      suggestEl.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-add-slug]');
        if (!btn) return;
        var slug = btn.getAttribute('data-add-slug');
        if (!isWatchedCity(slug)) toggleWatchCity(slug);
        addInput.value = '';
        suggestEl.hidden = true;
        renderWatchlist();
      });

      document.addEventListener('click', function (e) {
        if (!root.contains(e.target)) suggestEl.hidden = true;
      });
    }

    document.addEventListener('glotemp:watch-changed', renderWatchlist);
    document.addEventListener('glotemp:city-pinned', renderWatchlist);

    setInterval(function () {
      root.querySelectorAll('[data-gt-time]').forEach(function (el) {
        el.textContent = getLocalTimeInfo(el.getAttribute('data-gt-time')).timeStr;
      });
    }, 60000);

    renderWatchlist();
  }

  // =========================================================================
  // UPGRADE 2: 300+ CITY PHOTOGRAPHIC FINDER & SIDE-BY-SIDE SPREAD COMPARE
  // =========================================================================
  function initCityFinder() {
    var root = document.getElementById('city-finder-section');
    if (!root) return;

    var bandSelect = document.getElementById('finder-band-pills');
    var regionSelect = document.getElementById('finder-region');
    var timeSelect = document.getElementById('finder-time');
    var searchInput = document.getElementById('finder-search');
    var resultsEl = document.getElementById('finder-results');
    var countEl = document.getElementById('finder-count');
    var compareDrawer = document.getElementById('finder-compare-drawer');

    var state = { band: 'all', region: 'all', timeWindow: 'all', query: '', limit: 9 };
    var comparePair = [];

    var cities = getCities();
    if (regionSelect && cities.length) {
      var regions = Array.from(new Set(cities.map(function (c) { return c.region; }).filter(Boolean))).sort();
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
            '<span>Comparing <strong>' + esc(c1.name) + '</strong> — select a second city below to open the side-by-side spread.</span>' +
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
      var higher = a.mood === b.mood ? 'Identical pulse score right now' :
        (a.mood > b.mood ? (a.name + ' leads by ' + Math.abs(diff) + ' points right now') : (b.name + ' leads by ' + Math.abs(diff) + ' points right now'));

      function colHtml(c, band, lt) {
        return (
          '<div class="gt-compare-col">' +
            '<a href="/cities/' + esc(c.slug) + '.html" class="gt-compare-photo">' +
              photoImgHTML(c, 'comparison view', true) +
            '</a>' +
            '<div class="gt-compare-meta">' +
              '<div class="gt-card-titles">' +
                '<a href="/cities/' + esc(c.slug) + '.html" class="gt-watch-name">' + esc(c.name) + '</a>' +
                '<p class="gt-card-sub">' + esc(c.country) + ', ' + esc(lt.timeStr) + ' local</p>' +
                '<p class="gt-compare-sky" data-cmp-wx="' + esc(c.slug) + '"></p>' +
              '</div>' +
              scoreBlockHTML(c, band) +
            '</div>' +
          '</div>'
        );
      }

      compareDrawer.innerHTML =
        '<div class="gt-compare-panel">' +
          '<div class="gt-compare-header">' +
            '<div><h3>' + esc(a.name) + ' &amp; ' + esc(b.name) + '</h3><p class="gt-compare-delta">' + esc(higher) + '</p></div>' +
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
          ? (cityCountLabel() + ' cities')
          : (filtered.length + ' of ' + cityCountLabel() + ' cities');
      }

      if (!filtered.length) {
        resultsEl.innerHTML = '<p class="gt-finder-empty">No cities match that exact combination right now. Try broadening the mood or local time filter.</p>';
        return;
      }

      var slice = filtered.slice(0, state.limit);
      var html = slice.map(function (c, idx) {
        var band = getBandInfo(c.mood);
        var lt = getLocalTimeInfo(c.timezone);
        var watched = isWatchedCity(c.slug);
        var inCmp = comparePair.indexOf(c.slug) !== -1;
        return (
          '<article class="gt-finder-card' + (inCmp ? ' is-comparing' : '') + '">' +
            '<a class="gt-card-link" href="/cities/' + esc(c.slug) + '.html">' +
              '<span class="gt-photo-frame">' +
                photoImgHTML(c, 'place photograph', idx < 9) +
              '</span>' +
              '<span class="gt-card-caption">' +
                '<span class="gt-card-titles">' +
                  '<span class="gt-watch-name">' + esc(c.name) + '</span>' +
                  '<p class="gt-card-sub">' + esc(c.country) + ', ' + esc(lt.timeStr) + ' local</p>' +
                '</span>' +
                scoreBlockHTML(c, band) +
              '</span>' +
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
        state.limit += 9;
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
  // UPGRADE 3: CITY PAGE EDITORIAL DISPATCH + PHOTOGRAPHIC POSTCARD SHARE
  // =========================================================================
  function detectCitySlugFromPath() {
    var p = window.location.pathname || '';
    if (p.indexOf('/cities/') !== 0) return null;
    var seg = p.slice(8);
    if (seg.slice(-5) === '.html') seg = seg.slice(0, -5);
    if (seg.slice(-1) === '/') seg = seg.slice(0, -1);
    return seg && seg.indexOf('/') === -1 ? seg : null;
  }

  function drawPostcardCanvas(canvas, city, band, lt, wx, photoImg) {
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var W = 1200, H = 750;
    canvas.width = W;
    canvas.height = H;

    // Background photo (object-fit: cover) or warm dark fallback
    ctx.fillStyle = '#231E19';
    ctx.fillRect(0, 0, W, H);
    if (photoImg && photoImg.naturalWidth > 0) {
      var imgRatio = photoImg.naturalWidth / photoImg.naturalHeight;
      var boxRatio = W / H;
      var sx = 0, sy = 0, sw = photoImg.naturalWidth, sh = photoImg.naturalHeight;
      if (imgRatio > boxRatio) {
        sw = photoImg.naturalHeight * boxRatio;
        sx = (photoImg.naturalWidth - sw) / 2;
      } else {
        sh = photoImg.naturalWidth / boxRatio;
        sy = (photoImg.naturalHeight - sh) / 2;
      }
      ctx.drawImage(photoImg, sx, sy, sw, sh, 0, 0, W, H);
    }

    // Refined editorial gradient scrim
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0.0, 'rgba(16, 13, 10, 0.45)');
    grad.addColorStop(0.38, 'rgba(16, 13, 10, 0.12)');
    grad.addColorStop(0.75, 'rgba(16, 13, 10, 0.74)');
    grad.addColorStop(1.0, 'rgba(16, 13, 10, 0.90)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Top masthead
    ctx.fillStyle = 'rgba(250, 246, 240, 0.92)';
    ctx.font = '600 22px "Manrope", sans-serif';
    ctx.fillText('GLO-TEMP', 68, 74);
    ctx.textAlign = 'right';
    ctx.fillText('LIVE CITY PULSE', W - 68, 74);
    ctx.textAlign = 'left';

    // Bottom left: City + Country / Weather
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '500 94px "Fraunces", Georgia, serif';
    ctx.fillText(city.name, 68, 545);

    var metaLine = city.country + ' — ' + lt.dayStr + ' ' + lt.timeStr + ' local';
    if (wx && wx.temp != null) metaLine += ', ' + wx.temp + '°C ' + wx.label.toLowerCase();
    ctx.fillStyle = 'rgba(250, 246, 240, 0.88)';
    ctx.font = '400 28px "Manrope", sans-serif';
    ctx.fillText(metaLine, 68, 594);

    // Bottom right: Magazine cover score
    ctx.textAlign = 'right';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '500 132px "Fraunces", Georgia, serif';
    ctx.fillText(scoreOf(city.mood).toFixed(1), W - 68, 550);
    ctx.fillStyle = 'rgba(250, 246, 240, 0.92)';
    ctx.font = '600 24px "Manrope", sans-serif';
    ctx.fillText(band.label.toUpperCase(), W - 68, 594);
    ctx.textAlign = 'left';

    // Hairline + mood note & URL
    ctx.strokeStyle = 'rgba(250, 246, 240, 0.30)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(68, 626);
    ctx.lineTo(W - 68, 626);
    ctx.stroke();

    ctx.fillStyle = 'rgba(250, 246, 240, 0.88)';
    ctx.font = '400 24px "Manrope", sans-serif';
    ctx.fillText(band.guidance, 68, 676);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(250, 246, 240, 0.78)';
    ctx.font = '500 22px "Manrope", sans-serif';
    ctx.fillText('glo-temp.com/cities/' + city.slug, W - 68, 676);
    ctx.textAlign = 'left';
  }

  function openShareCardModal(city, band, lt, wx) {
    var existing = document.getElementById('gt-share-modal');
    if (existing) existing.remove();

    var modal = document.createElement('div');
    modal.id = 'gt-share-modal';
    modal.className = 'gt-modal-backdrop';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Share city postcard');

    var nowSummary = city.country + ' — ' + lt.dayStr + ' ' + lt.timeStr + ' local' +
      (wx && wx.temp != null ? (', ' + wx.temp + '°C ' + wx.label.toLowerCase()) : '');

    var shareText = city.name + ' (' + city.country + ') on Glo-Temp right now: ' +
      band.label + ' ' + scoreOf(city.mood).toFixed(1) + '/10, ' + lt.dayStr + ' ' + lt.timeStr +
      (wx && wx.temp != null ? (', ' + wx.temp + '°C ' + wx.label.toLowerCase()) : '') +
      ' — https://glo-temp.com/cities/' + city.slug + '.html';

    modal.innerHTML =
      '<div class="gt-modal-card">' +
        '<div class="gt-modal-head">' +
          '<div><p class="gt-kicker">Collectible postcard</p><h3>' + esc(city.name) + ' Pulse Card</h3></div>' +
          '<button type="button" class="gt-mini-btn gt-mini-btn--ghost" id="gt-share-close" aria-label="Close">×</button>' +
        '</div>' +
        '<div class="gt-canvas-wrap"><canvas id="gt-pulse-canvas" width="1200" height="750"></canvas></div>' +
        '<div class="gt-share-postcard" id="gt-share-preview" role="img" aria-label="' + esc(city.name) + ' photographic pulse postcard">' +
          '<img class="gt-share-postcard-img" id="gt-postcard-img" src="' + esc(primaryPhotoUrl(city)) + '"' +
            ' alt="' + esc(city.name) + ' photograph"' +
            ' data-gt-city-name="' + esc(city.name) + '"' +
            ' data-gt-city-region="' + esc(city.region || '') + '"' +
            ' onerror="window.__gtPhotoFallback && window.__gtPhotoFallback(this)">' +
          '<div class="gt-share-postcard-scrim" aria-hidden="true"></div>' +
          '<div class="gt-sp-top">' +
            '<span>Glo-Temp</span>' +
            '<span>Live City Pulse</span>' +
          '</div>' +
          '<div class="gt-sp-bottom">' +
            '<div class="gt-sp-main">' +
              '<div class="gt-sp-city">' +
                '<p class="gt-sp-name">' + esc(city.name) + '</p>' +
                '<p class="gt-sp-country">' + esc(nowSummary) + '</p>' +
              '</div>' +
              '<div class="gt-sp-score">' +
                '<p class="gt-sp-num">' + scoreOf(city.mood).toFixed(1) + '</p>' +
                '<p class="gt-sp-band">' + esc(band.label) + '</p>' +
              '</div>' +
            '</div>' +
            '<div class="gt-sp-foot">' +
              '<p class="gt-sp-guide">' + esc(band.guidance) + '</p>' +
              '<p class="gt-sp-url">glo-temp.com/cities/' + esc(city.slug) + '</p>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="gt-modal-actions">' +
          '<button type="button" class="gt-mini-btn gt-mini-btn--primary" id="gt-download-card">Download PNG postcard</button>' +
          '<button type="button" class="gt-mini-btn" id="gt-copy-summary">Copy for WhatsApp / X</button>' +
          '<span class="gt-copy-feedback" id="gt-copy-feedback" aria-live="polite"></span>' +
        '</div>' +
      '</div>';

    document.body.appendChild(modal);

    var canvas = modal.querySelector('#gt-pulse-canvas');
    var postcardImg = modal.querySelector('#gt-postcard-img');
    var redraw = function () { drawPostcardCanvas(canvas, city, band, lt, wx, postcardImg); };
    if (postcardImg.complete && postcardImg.naturalWidth > 0) redraw();
    else postcardImg.addEventListener('load', redraw);

    modal.querySelector('#gt-share-close').addEventListener('click', function () { modal.remove(); });
    modal.addEventListener('click', function (e) { if (e.target === modal) modal.remove(); });

    modal.querySelector('#gt-download-card').addEventListener('click', function () {
      redraw();
      var a = document.createElement('a');
      a.download = 'glotemp-' + city.slug + '-postcard.png';
      try {
        a.href = canvas.toDataURL('image/png');
        a.click();
      } catch (e) {}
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
    section.setAttribute('aria-label', 'Right now and 3-day outlook');

    section.innerHTML =
      '<div class="gt-brief-spread">' +
        '<figure class="gt-brief-media">' +
          '<div class="gt-brief-photo-frame">' +
            photoImgHTML(city, 'editorial view', true) +
          '</div>' +
          '<figcaption class="gt-brief-photo-caption">' +
            '<span id="gt-brief-clock">' + esc(lt.dayStr) + ' ' + esc(lt.timeStr) + ' local</span>' +
            '<span id="gt-brief-wx"></span>' +
          '</figcaption>' +
        '</figure>' +
        '<div class="gt-brief-editorial">' +
          '<div class="gt-brief-top">' +
            '<p class="gt-kicker">Today in ' + esc(city.name) + '</p>' +
            '<button type="button" class="gt-text-btn" id="gt-brief-share">Share postcard</button>' +
          '</div>' +
          '<h2>Should you head out in ' + esc(city.name) + ' today?</h2>' +
          '<div class="gt-brief-verdict">' +
            '<span class="gt-brief-score">' + scoreOf(city.mood).toFixed(1) + '</span>' +
            '<span class="gt-brief-band-word">' + esc(band.label) + '</span>' +
          '</div>' +
          '<p class="gt-brief-answer" id="gt-brief-guidance">' + esc(band.guidance) + '</p>' +
          '<div class="gt-forecast-strip" id="gt-forecast-strip" aria-label="3-day outlook"></div>' +
          '<div class="gt-brief-footer">' +
            '<span>Plan a visit</span>' +
            '<a href="https://booking.com/searchresults?ss=' + encName + '" target="_blank" rel="noopener noreferrer">Stays</a>' +
            '<a href="https://www.skyscanner.com/transport/flights/" target="_blank" rel="noopener noreferrer">Flights</a>' +
            '<a href="https://www.opentable.com/s?term=' + encName + '" target="_blank" rel="noopener noreferrer">Tables</a>' +
            '<button type="button" class="gt-text-btn gt-brief-save' + (watched ? ' is-active' : '') + '" id="gt-brief-watch">' + (watched ? 'Saved to My Cities' : 'Save to My Cities') + '</button>' +
          '</div>' +
        '</div>' +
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

    fetchCityWeather(city, true).then(function (wx) {
      liveWx = wx;
      var wxEl = section.querySelector('#gt-brief-wx');
      var strip = section.querySelector('#gt-forecast-strip');

      if (wxEl) {
        wxEl.textContent = wx && wx.temp != null ? (wx.temp + '°C, ' + wx.label.toLowerCase()) : '';
      }
      if (strip && wx && Array.isArray(wx.daily)) {
        var labels = ['Today', 'Tomorrow', 'Day 3'];
        strip.innerHTML = wx.daily.map(function (d, i) {
          return (
            '<div class="gt-forecast-day">' +
              '<span class="gt-forecast-label">' + esc(labels[i] || d.date) + '</span>' +
              '<strong>' + d.max + '°<span class="gt-forecast-min"> / ' + d.min + '°</span></strong>' +
              '<span class="gt-forecast-cond">' + esc(d.label) + (d.rain != null && d.rain >= 30 ? ', ' + d.rain + '% rain' : '') + '</span>' +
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
