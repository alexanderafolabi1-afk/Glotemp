// Glotemp Curator Layer — Editorial Niche & Provenance Upgrades
// 1. Homepage 12-Vertical Curator's Desk (#curator-vertical-desk)
// 2. City Page Glotemp Editorial · City Character & Provenance Dossier
// Strictly grounded in real CITIES_DATA, GlotempVerticalSignature,
// GlotempFoodSignature, and CITY_TRIVIA. Zero fabricated readings.
(function () {
  'use strict';

  (function ensureStylesheet() {
    if (document.querySelector('link[href*="glotemp-curator.css"]')) return;
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/glotemp-curator.css';
    document.head.appendChild(link);
  })();

  var VERTICALS = [
    { key: 'pulse', label: 'Pulse', desc: 'Overall city energy right now: pace, mood band, and verifiable local character.' },
    { key: 'food', label: 'Food', desc: 'Recognised local dishes, table culture, and what each city is genuinely known for eating.' },
    { key: 'tech', label: 'Tech', desc: 'Engineering hubs, research campuses, hardware ecosystems, and founder centres.' },
    { key: 'finance', label: 'Finance', desc: 'Exchanges, banking districts, trade corridors, and capital markets.' },
    { key: 'work', label: 'Work', desc: 'Employment hubs, remote-work rhythm, and commercial districts.' },
    { key: 'property', label: 'Property', desc: 'Neighbourhood architecture, housing pressure, and urban form.' },
    { key: 'education', label: 'Education', desc: 'Universities, libraries, and historic academic centres.' },
    { key: 'sport', label: 'Sport', desc: 'Stadiums, club culture, and match-day energy.' },
    { key: 'entertainment', label: 'Entertainment', desc: 'Live music, cinema, theatre, and after-dark districts.' },
    { key: 'fashion', label: 'Fashion', desc: 'Design houses, textile heritage, and independent street style.' },
    { key: 'health', label: 'Health', desc: 'Medical centres, walkability, air, and daily pace.' },
    { key: 'transport', label: 'Transport', desc: 'Rail networks, metro lines, ports, and how the city moves.' }
  ];

  // Cities with rich hand-curated entries in city-vertical-signature.js / city-food-signature.js
  var CURATED_POOL = [
    'london', 'tokyo', 'nyc', 'paris', 'singapore', 'seoul', 'berlin', 'dubai',
    'lagos', 'nairobi', 'lisbon', 'barcelona', 'osaka', 'bangkok', 'istanbul',
    'sydney', 'toronto', 'mexico-city', 'sao-paulo', 'buenos-aires', 'mumbai',
    'delhi', 'shanghai', 'hong-kong', 'cairo', 'cape-town', 'amsterdam', 'zurich',
    'stockholm', 'helsinki', 'vienna', 'kyoto', 'milan', 'rome', 'madrid', 'dublin'
  ];

  var PREBUILT_COMPARE = new Set([
    'ankara', 'bangkok', 'beijing', 'berlin', 'bogota', 'buenos-aires', 'cairo',
    'delhi', 'dubai', 'hong-kong', 'istanbul', 'lagos', 'lima', 'london',
    'medellin', 'mexico-city', 'moscow', 'mumbai', 'nairobi', 'nyc', 'osaka',
    'paris', 'santiago', 'sao-paulo', 'seoul', 'shanghai', 'singapore', 'sydney',
    'tokyo', 'toronto'
  ]);

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function getCities() {
    return Array.isArray(window.CITIES_DATA) ? window.CITIES_DATA : [];
  }

  function getBandInfo(mood) {
    if (window.GlotempCore && typeof window.GlotempCore.moodToBand === 'function') {
      var b = window.GlotempCore.moodToBand(mood);
      var key = String(b.band || 'equilibrium').toLowerCase();
      var label = key.charAt(0).toUpperCase() + key.slice(1);
      var palette = { charged: '#B84A27', warm: '#B07228', equilibrium: '#4E6B58', restrained: '#5A6778', low: '#6E665E' };
      return { key: key, label: label, color: palette[key] || '#4E6B58' };
    }
    var v = typeof mood === 'number' && !isNaN(mood) ? mood : 5.0;
    if (v >= 8.5) return { key: 'charged', label: 'Charged', color: '#B84A27' };
    if (v >= 7.0) return { key: 'warm', label: 'Warm', color: '#B07228' };
    if (v >= 5.0) return { key: 'equilibrium', label: 'Equilibrium', color: '#4E6B58' };
    if (v >= 3.0) return { key: 'restrained', label: 'Restrained', color: '#5A6778' };
    return { key: 'low', label: 'Low', color: '#6E665E' };
  }

  function localTimeStr(tz) {
    if (!tz) return '';
    try {
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: tz,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(new Date());
    } catch (e) {
      return '';
    }
  }

  function formatMetroPop(n) {
    if (!n || typeof n !== 'number') return '—';
    if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M metro';
    if (n >= 1000) return Math.round(n / 1000) + 'K metro';
    return String(n);
  }

  function compareHref(slugA, slugB) {
    if (PREBUILT_COMPARE.has(slugA) && PREBUILT_COMPARE.has(slugB) && slugA !== slugB) {
      var pair = [slugA, slugB].sort();
      return '/compare/' + encodeURIComponent(pair[0] + '-vs-' + pair[1]) + '/';
    }
    return '/compare/?a=' + encodeURIComponent(slugA) + '&b=' + encodeURIComponent(slugB);
  }

  function verticalNoteFor(verticalKey, city) {
    if (verticalKey === 'food' && window.GlotempFoodSignature && typeof window.GlotempFoodSignature.text === 'function') {
      var food = window.GlotempFoodSignature.text(city.slug);
      if (food) return 'Known for ' + food.charAt(0).toLowerCase() + food.slice(1) + '.';
    }
    if (verticalKey === 'pulse') {
      var triviaMap = typeof CITY_TRIVIA !== 'undefined' ? CITY_TRIVIA : window.CITY_TRIVIA;
      if (triviaMap && Array.isArray(triviaMap[city.slug]) && triviaMap[city.slug][0]) {
        return triviaMap[city.slug][0];
      }
    }
    if (window.GlotempVerticalSignature && typeof window.GlotempVerticalSignature.signatureText === 'function') {
      var sig = window.GlotempVerticalSignature.signatureText(verticalKey, city);
      if (sig) return sig;
    }
    var triviaFallback = typeof CITY_TRIVIA !== 'undefined' ? CITY_TRIVIA : window.CITY_TRIVIA;
    if (triviaFallback && Array.isArray(triviaFallback[city.slug]) && triviaFallback[city.slug][0]) {
      return triviaFallback[city.slug][0];
    }
    return city.name + ', ' + city.country + ' (' + (city.region || 'Global register') + ').';
  }

  // =========================================================================
  // 1. HOMEPAGE: 12-VERTICAL CURATOR'S DESK
  // =========================================================================
  function initHomepageDesk() {
    var root = document.getElementById('curator-vertical-desk');
    if (!root) return;
    var cities = getCities();
    if (!cities.length) return;

    var bySlug = {};
    cities.forEach(function (c) { bySlug[c.slug] = c; });

    var activeVertical = 'food';
    var pageOffset = 0;

    function candidateCities(vKey) {
      var pool = CURATED_POOL.map(function (s) { return bySlug[s]; }).filter(Boolean);
      if (vKey === 'food' && window.GlotempFoodSignature) {
        pool = pool.filter(function (c) { return window.GlotempFoodSignature.has(c.slug); });
      }
      if (pool.length < 4) pool = cities.slice(0, 24);
      // Deterministic gentle order per vertical so each vertical feels distinct
      var shift = VERTICALS.findIndex(function (v) { return v.key === vKey; }) * 3;
      var rotated = pool.slice(shift % pool.length).concat(pool.slice(0, shift % pool.length));
      return rotated;
    }

    function render() {
      var vObj = VERTICALS.find(function (v) { return v.key === activeVertical; }) || VERTICALS[0];
      var list = candidateCities(activeVertical);
      var start = (pageOffset * 4) % list.length;
      var chosen = [];
      for (var i = 0; i < 4 && i < list.length; i++) {
        chosen.push(list[(start + i) % list.length]);
      }

      var tabsHtml = VERTICALS.map(function (v) {
        var active = v.key === activeVertical ? ' is-active' : '';
        return '<button type="button" class="gt-vtab' + active + '" data-vtab="' + esc(v.key) + '" aria-pressed="' + (v.key === activeVertical ? 'true' : 'false') + '">' + esc(v.label) + '</button>';
      }).join('');

      var cardsHtml = chosen.map(function (c) {
        var band = getBandInfo(c.mood);
        var lt = localTimeStr(c.timezone);
        var note = verticalNoteFor(activeVertical, c);
        var vertUrl = '/cities/' + esc(c.slug) + '/' + esc(activeVertical) + '/';
        var cityUrl = '/cities/' + esc(c.slug) + '.html';
        return (
          '<article class="gt-vdesk-card">' +
            '<a class="gt-vdesk-photo-link" href="' + cityUrl + '">' +
              '<img src="/city-media/' + encodeURIComponent(c.slug) + '/1.jpg" alt="' + esc(c.name) + ', ' + esc(c.country) + '" loading="lazy" decoding="async" onerror="if(window.__gtPhotoFallback)window.__gtPhotoFallback(this)">' +
            '</a>' +
            '<div class="gt-vdesk-body">' +
              '<div class="gt-vdesk-card-head">' +
                '<a class="gt-vdesk-city" href="' + cityUrl + '">' + esc(c.name) + '</a>' +
                '<span class="gt-vdesk-score" style="--band:' + band.color + '">' + Number(c.mood || 5).toFixed(1) + ' ' + esc(band.label) + '</span>' +
              '</div>' +
              '<p class="gt-vdesk-sub">' + esc(c.country) + (lt ? ' · ' + esc(lt) + ' local' : '') + '</p>' +
              '<p class="gt-vdesk-note">' + esc(note) + '</p>' +
              '<div class="gt-vdesk-foot">' +
                '<span class="gt-vdesk-label">Glotemp Editorial</span>' +
                '<a class="gt-editorial-link" href="' + vertUrl + '">' + esc(vObj.label) + ' lens &rarr;</a>' +
              '</div>' +
            '</div>' +
          '</article>'
        );
      }).join('');

      root.innerHTML =
        '<div class="gt-curator-header">' +
          '<div>' +
            '<p class="gt-curator-kicker">Glotemp Editorial · Twelve Lenses</p>' +
            '<h2>Decide by what matters to you</h2>' +
          '</div>' +
          '<span class="gt-curator-meta">300+ cities · 12 verticals</span>' +
        '</div>' +
        '<p class="gt-curator-lead">A single mood score never tells you whether a city fits a work sprint, a food trip, or a move. Pick one of Glotemp&rsquo;s twelve curated lenses to inspect real cities side by side.</p>' +
        '<div class="gt-vtabs" role="tablist" aria-label="Choose a vertical lens">' + tabsHtml + '</div>' +
        '<div class="gt-vdesk-intro">' +
          '<p class="gt-vdesk-desc"><strong>' + esc(vObj.label) + ':</strong> ' + esc(vObj.desc) + '</p>' +
          '<div class="gt-vdesk-controls">' +
            '<button type="button" class="gt-editorial-btn" id="gt-vdesk-next">Show another four</button>' +
            '<a class="gt-editorial-link" href="/rankings/' + esc(vObj.key) + '/">Full ' + esc(vObj.label) + ' rankings &rarr;</a>' +
          '</div>' +
        '</div>' +
        '<div class="gt-vdesk-grid">' + cardsHtml + '</div>' +
        '<div class="gt-provenance-bar">' +
          '<p class="gt-provenance-copy"><strong>Curated Reading Provenance:</strong> Glotemp combines a versioned 12-vertical method, live Open-Meteo conditions, and curated city notes &mdash; never an empty crowd-vote average.</p>' +
          '<div class="gt-provenance-links">' +
            '<a class="gt-editorial-link" href="/compare/">Compare any two cities &rarr;</a>' +
            '<a class="gt-editorial-link" href="/rankings/">All 12 rankings &rarr;</a>' +
            '<a class="gt-editorial-link" href="/methodology/">Methodology &rarr;</a>' +
          '</div>' +
        '</div>';

      root.querySelectorAll('[data-vtab]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          activeVertical = btn.getAttribute('data-vtab');
          pageOffset = 0;
          render();
        });
      });

      var nextBtn = root.querySelector('#gt-vdesk-next');
      if (nextBtn) {
        nextBtn.addEventListener('click', function () {
          pageOffset += 1;
          render();
        });
      }
    }

    render();
  }

  // =========================================================================
  // 2. CITY PAGES: GLOTEMP EDITORIAL CHARACTER & PROVENANCE DOSSIER
  // =========================================================================
  function initCityDossier() {
    var m = window.location.pathname.match(/\/cities\/([a-z0-9-]+)\.html/i);
    if (!m) return;
    if (document.getElementById('gt-curator-dossier')) return;

    var slug = m[1];
    var cities = getCities();
    var city = cities.find(function (c) { return c.slug === slug; });
    if (!city) return;

    var triviaMap = typeof CITY_TRIVIA !== 'undefined' ? CITY_TRIVIA : window.CITY_TRIVIA;
    var facts = (triviaMap && Array.isArray(triviaMap[slug])) ? triviaMap[slug] : [];
    var foodSig = (window.GlotempFoodSignature && typeof window.GlotempFoodSignature.text === 'function')
      ? window.GlotempFoodSignature.text(slug)
      : null;

    // Pick 3 smart peer cities for instant head-to-head comparison:
    // 1) closest mood in a different country, 2) same region peer, 3) contrasting mood iconic peer
    var others = cities.filter(function (c) { return c.slug !== slug; });
    var peers = [];
    var sameBand = others
      .filter(function (c) { return c.country !== city.country && Math.abs((c.mood || 5) - (city.mood || 5)) <= 0.6; })
      .sort(function (a, b) { return (a.rank || 999) - (b.rank || 999); })[0];
    if (sameBand) peers.push(sameBand);

    var sameRegion = others
      .filter(function (c) { return c.region === city.region && !peers.some(function (p) { return p.slug === c.slug; }); })
      .sort(function (a, b) { return (a.rank || 999) - (b.rank || 999); })[0];
    if (sameRegion) peers.push(sameRegion);

    var contrast = others
      .filter(function (c) { return c.country !== city.country && !peers.some(function (p) { return p.slug === c.slug; }); })
      .sort(function (a, b) { return Math.abs((b.mood || 5) - (city.mood || 5)) - Math.abs((a.mood || 5) - (city.mood || 5)); })[0];
    if (contrast) peers.push(contrast);

    var band = getBandInfo(city.mood);
    var factsHtml = facts.length
      ? '<ul class="gt-dossier-facts">' + facts.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>'
      : '<p class="gt-vdesk-note">' + esc(city.name) + ' is read on Glotemp&rsquo;s 12-vertical register alongside 300+ global cities.</p>';

    var comparePills = peers.map(function (p) {
      return '<a class="gt-editorial-btn" href="' + compareHref(city.slug, p.slug) + '">' + esc(city.name) + ' vs ' + esc(p.name) + ' &rarr;</a>';
    }).join('');

    var section = document.createElement('section');
    section.id = 'gt-curator-dossier';
    section.className = 'glass-card gt-curator-dossier';
    section.setAttribute('aria-label', 'Glotemp Editorial character and provenance');
    section.innerHTML =
      '<div class="gt-curator-header">' +
        '<div>' +
          '<p class="gt-curator-kicker">Glotemp Editorial · Curated Character</p>' +
          '<h2>What gives ' + esc(city.name) + ' its pulse</h2>' +
        '</div>' +
        '<span class="gt-curator-meta">Editorial note · not a crowd poll</span>' +
      '</div>' +
      '<div class="gt-dossier-grid">' +
        '<div class="gt-dossier-block">' +
          '<h3 class="gt-dossier-subhead">Verifiable city notes</h3>' +
          factsHtml +
        '</div>' +
        '<div class="gt-dossier-block">' +
          '<h3 class="gt-dossier-subhead">Register context</h3>' +
          '<dl class="gt-dossier-kv">' +
            '<dt>Band</dt><dd>' + esc(band.label) + ' (' + Number(city.mood || 5).toFixed(1) + ' / 10)</dd>' +
            '<dt>Region</dt><dd>' + esc(city.region || city.country) + '</dd>' +
            '<dt>Scale</dt><dd>' + esc(formatMetroPop(city.metro_pop)) + '</dd>' +
            (foodSig ? '<dt>Known table</dt><dd>' + esc(foodSig) + '</dd>' : '') +
            '<dt>Lenses</dt><dd>12 verticals tracked</dd>' +
          '</dl>' +
        '</div>' +
      '</div>' +
      '<div class="gt-dossier-compare-row">' +
        '<span class="gt-dossier-compare-label">Compare ' + esc(city.name) + ' head-to-head:</span>' +
        '<div class="gt-dossier-compare-pills">' + comparePills + '<a class="gt-editorial-link" href="/compare/?a=' + esc(city.slug) + '">Pick any city &rarr;</a></div>' +
      '</div>' +
      '<div class="gt-provenance-bar">' +
        '<p class="gt-provenance-copy"><strong>Reading Provenance:</strong> Curated by Glotemp across 12 verticals with live Open-Meteo conditions and public signals.</p>' +
        '<div class="gt-provenance-links">' +
          '<a class="gt-editorial-link" href="/methodology/">How a reading is made &rarr;</a>' +
          '<a class="gt-editorial-link" href="/rankings/">All 12 rankings &rarr;</a>' +
        '</div>' +
      '</div>';

    // Mount right after .gt-city-brief if present, otherwise after .city-hero,
    // keeping clear of the London forecast note and glotemp-personality.js toast.
    var anchor = document.querySelector('.gt-city-brief') || document.querySelector('.city-hero');
    if (anchor && anchor.parentNode) {
      anchor.parentNode.insertBefore(section, anchor.nextSibling);
    }
  }

  function boot() {
    initHomepageDesk();
    // Let glotemp-value-upgrades.js mount .gt-city-brief first on city pages
    setTimeout(initCityDossier, 120);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
