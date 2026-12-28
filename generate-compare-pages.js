#!/usr/bin/env node
// Generate /compare/<cityA>-vs-<cityB>/index.html for every pair among the
// top 30 cities by rank (metro population x internet penetration) --
// C(30,2) = 435 head-to-head pages. Top 30 is the defensible high-intent
// cut: big enough to cover "London vs Tokyo"-style searches, small enough
// that every page has real signal behind it.
const fs = require('fs');
const path = require('path');
const GlotempLandmarks = require('./city-landmarks.js');

const TOP_N = 30;

const citiesDataContent = fs.readFileSync('./cities-data.js', 'utf8');
const citiesMatch = citiesDataContent.match(/const CITIES_DATA = \[([\s\S]*?)\];/);
if (!citiesMatch) { console.error('Could not parse CITIES_DATA'); process.exit(1); }
const cityLines = citiesMatch[1].split('\n').filter(l => l.includes('{ slug:'));
const allCities = cityLines.map(line => {
  const m = line.match(/\{ slug: '([^']+)', name: '([^']+)', country: '([^']+)'.*rank: (\d+)/);
  return m ? { slug: m[1], name: m[2], country: m[3], rank: parseInt(m[4], 10) } : null;
}).filter(Boolean);

const topCities = allCities.filter(c => c.rank <= TOP_N).sort((a, b) => a.slug.localeCompare(b.slug));

function pairs(list) {
  const out = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      out.push([list[i], list[j]]);
    }
  }
  return out;
}

function pageHTML(a, b) {
  const slug = `${a.slug}-vs-${b.slug}`;
  const title = `${a.name} vs ${b.name}`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="theme-color" content="#06060A" />
  <meta name="description" content="${title}, head to head: live mood, coverage and per-vertical readings compared side by side.">
  <meta property="og:title" content="${title} - Glo-Temp" />
  <meta property="og:description" content="${title}, head to head: live mood, coverage and per-vertical readings compared side by side." />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="https://glo-temp.com/compare/${slug}/" />
  <meta property="og:image" content="https://glo-temp.com/assets/logo.png" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="canonical" href="https://glo-temp.com/compare/${slug}/" />
  <link rel="alternate" hreflang="en" href="https://glo-temp.com/compare/${slug}/" />
  <link rel="alternate" hreflang="es" href="https://glo-temp.com/compare/${slug}/" />
  <link rel="alternate" hreflang="fr" href="https://glo-temp.com/compare/${slug}/" />
  <link rel="alternate" hreflang="de" href="https://glo-temp.com/compare/${slug}/" />
  <link rel="alternate" hreflang="pt" href="https://glo-temp.com/compare/${slug}/" />
  <link rel="alternate" hreflang="ja" href="https://glo-temp.com/compare/${slug}/" />
  <link rel="alternate" hreflang="x-default" href="https://glo-temp.com/compare/${slug}/" />
  <link rel="manifest" href="/manifest.json" />
  <link rel="icon" type="image/png" sizes="192x192" href="/assets/icon-192.png" />
  <link rel="icon" type="image/png" sizes="32x32" href="/assets/favicon.png" />
  <link rel="apple-touch-icon" sizes="180x180" href="/assets/apple-touch-icon.png" />
  <title>${title} - Glo-Temp</title>

  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "name": "${title}",
    "description": "${title}, head to head across all 12 verticals.",
    "url": "https://glo-temp.com/compare/${slug}/"
  }
  </script>

  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="preconnect" href="https://hnysztednzqfzbmiqqgl.supabase.co" />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT,WONK@0,9..144,100..900,0..100,0..1&family=Manrope:wght@400..700&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/styles.css?v=61" />
  <style>
    .compare-header-row {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      gap: 1rem;
      align-items: center;
      text-align: center;
      padding: 1.5rem;
    }
    @media (max-width: 600px) {
      .compare-header-row { grid-template-columns: 1fr; }
    }
    .compare-side h2 { font-family: var(--font-display); font-size: 1.6rem; margin-bottom: 0.2rem; }
    .compare-side p { color: var(--sand); font-size: 0.85rem; }
    .compare-vs { font-family: var(--font-mono); color: var(--sand); font-size: 0.9rem; }
    .compare-metric-row {
      position: relative;
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      gap: 1rem;
      align-items: center;
      padding: 0.9rem 1.5rem;
      border-bottom: 1px solid var(--hairline);
      overflow: hidden;
    }
    .compare-metric-row:last-child { border-bottom: none; }
    /* Translucent light-band, radiating from the centre toward whichever
       side is winning -- see mood-resonance-field.png. */
    .compare-metric-row::before {
      content: '';
      position: absolute;
      inset: -8px 0;
      background: radial-gradient(ellipse 65% 220% at 50% 50%, rgba(154, 115, 255, 0.6) 0%, rgba(70, 226, 214, 0.28) 55%, transparent 78%);
      filter: blur(12px);
      opacity: 0.5;
      transition: opacity 300ms ease;
      pointer-events: none;
    }
    .compare-metric-row:hover::before { opacity: 1; }
    .compare-metric-row > * { position: relative; }
    .compare-metric-label {
      grid-column: 1 / -1;
      font-family: var(--font-mono);
      font-size: 0.72rem;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--sand);
      text-align: center;
      margin-bottom: 0.3rem;
    }
    .compare-metric-value { font-family: var(--font-mono); font-size: 1.1rem; }
    .compare-metric-value.left { text-align: right; }
    .compare-metric-value.right { text-align: left; }
    .compare-metric-value.winner { color: var(--band-warm); font-weight: 600; }
  </style>
  <script src="/glotemp-analytics.js" defer></script>
</head>
<body>
  <nav id="site-nav"></nav>
  <script src="/nav-component.js"></script>
  <script src="/footer-social.js" defer></script>

  <main class="page-main">
    <section class="glass-card page-header">
      <p class="eyebrow">Head to head</p>
      <h1>${title}</h1>
      <p class="section-copy" style="color:var(--sand);">Live mood, coverage, and vertical-by-vertical readings, side by side.</p>
    </section>

    <section class="glass-card" style="padding:0; overflow:hidden;">
      <div class="compare-header-row">
        <a class="compare-side" href="/cities/${a.slug}.html" data-city-link="${a.slug}" data-city-nav="false" style="text-decoration:none;">
          <h2 id="a-name" style="color:var(--ivory); display:flex; align-items:center; justify-content:center; gap:0.5rem;">${GlotempLandmarks.cityIconHTML(a.slug, { size: 24, className: 'city-landmark-icon' })}<span>${a.name}</span></h2>
          <p>${a.country}</p>
          <p id="a-band" style="font-family:var(--font-mono); text-transform:uppercase; font-size:0.8rem;">-</p>
        </a>
        <span class="compare-vs">VS</span>
        <a class="compare-side" href="/cities/${b.slug}.html" data-city-link="${b.slug}" data-city-nav="false" style="text-decoration:none;">
          <h2 id="b-name" style="color:var(--ivory); display:flex; align-items:center; justify-content:center; gap:0.5rem;">${GlotempLandmarks.cityIconHTML(b.slug, { size: 24, className: 'city-landmark-icon' })}<span>${b.name}</span></h2>
          <p>${b.country}</p>
          <p id="b-band" style="font-family:var(--font-mono); text-transform:uppercase; font-size:0.8rem;">-</p>
        </a>
      </div>
    </section>

    <section class="glass-card" style="padding:0; overflow:hidden;">
      <div id="compare-metrics"></div>
    </section>

    <section class="glass-card" style="text-align:center; padding:2rem;">
      <p style="color:var(--sand); margin-bottom:1rem;">Want the full picture for either city?</p>
      <div class="secondary-links-row">
        <a href="/cities/${a.slug}.html" class="secondary-link">🏙️ ${a.name} profile</a>
        <a href="/cities/${b.slug}.html" class="secondary-link">🏙️ ${b.name} profile</a>
      </div>
    </section>
  </main>

  <footer class="footer glass">
    <p>© 2026 RenviaIT Ltd. All rights reserved.</p>
    <p class="small-print">
      <a href="/privacy">Privacy Policy</a> | <a href="/terms">Terms of Service</a> | <a href="#" id="cookie-settings">Cookie Settings</a>
    </p>
    <p class="small-print"><a href="mailto:info@glo-temp.com" class="contact-link">info@glo-temp.com</a></p>
    <p class="small-print footer-lang-row">
      <button type="button" id="lang-switch" class="footer-lang">Language</button>
    </p>
  </footer>

  <script src="/cities-data.js"></script>
  <script src="/glotemp-core.js"></script>
  <script src="/city-landmarks.js"></script>
  <script src="/city-landmark-photos.js"></script>
  <script>
    // var, not const: tempo-economy.js (loaded below) also declares
    // these; var redeclaration across scripts is a safe no-op.
    var SUPABASE_URL = SUPABASE_URL || 'https://hnysztednzqfzbmiqqgl.supabase.co';
    var SUPABASE_ANON_KEY = SUPABASE_ANON_KEY || 'sb_publishable_AV3IDw0gfEnwf4ZSTYQPRQ_tzDogHi_';
    const CITY_A = '${a.slug}';
    const CITY_B = '${b.slug}';
    const VERTICALS = [
      { slug: 'pulse', label: 'Pulse', metric: 'sentiment_score', unit: '/ 10' },
      { slug: 'tech', label: 'Tech', metric: 'developer_activity', unit: '' },
      { slug: 'finance', label: 'Finance', metric: 'currency_strength', unit: '/ 10' },
      { slug: 'work', label: 'Work', metric: 'salary_competitiveness', unit: '/ 100' },
      { slug: 'property', label: 'Property', metric: 'property_appreciation', unit: '% / yr' },
      { slug: 'education', label: 'Education', metric: 'education_quality_score', unit: '/ 10' },
      { slug: 'sport', label: 'Sport', metric: 'active_participation', unit: '%' },
      { slug: 'entertainment', label: 'Entertainment', metric: 'nightlife_score', unit: '/ 10' },
      { slug: 'fashion', label: 'Fashion', metric: 'style_influence', unit: '/ 10' },
      { slug: 'food', label: 'Food', metric: 'culinary_diversity', unit: '/ 10' },
      { slug: 'health', label: 'Health', metric: 'wellness_index', unit: '/ 10' },
      { slug: 'transport', label: 'Transport', metric: 'transit_quality', unit: '/ 10' },
    ];

    function renderMood() {
      const a = window.CITIES_DATA.find(c => c.slug === CITY_A);
      const b = window.CITIES_DATA.find(c => c.slug === CITY_B);
      if (a) {
        const { band, color } = GlotempCore.moodToBand(a.mood);
        document.getElementById('a-band').textContent = band + ' · ' + a.mood.toFixed(1) + '/10';
        document.getElementById('a-band').style.color = color;
      }
      if (b) {
        const { band, color } = GlotempCore.moodToBand(b.mood);
        document.getElementById('b-band').textContent = band + ' · ' + b.mood.toFixed(1) + '/10';
        document.getElementById('b-band').style.color = color;
      }
      if (a && b) GlotempCore.applyMoodBackground((a.mood + b.mood) / 2);
    }

    async function loadComparison() {
      const container = document.getElementById('compare-metrics');
      try {
        const resp = await fetch(
          \`\${SUPABASE_URL}/rest/v1/latest_readings?city_slug=in.(\${CITY_A},\${CITY_B})&metric=in.(\${VERTICALS.map(v => v.metric).join(',')})&select=city_slug,vertical,metric,value&order=fetched_at.desc&limit=1500\`,
          { headers: { apikey: SUPABASE_ANON_KEY, Authorization: \`Bearer \${SUPABASE_ANON_KEY}\`, Accept: 'application/json' } }
        );
        const rows = resp.ok ? await resp.json() : [];

        container.innerHTML = VERTICALS.map(v => {
          const aRows = rows.filter(r => r.city_slug === CITY_A && r.metric === v.metric && typeof r.value === 'number');
          const bRows = rows.filter(r => r.city_slug === CITY_B && r.metric === v.metric && typeof r.value === 'number');
          const aVal = aRows.length ? aRows.reduce((s, r) => s + r.value, 0) / aRows.length : null;
          const bVal = bRows.length ? bRows.reduce((s, r) => s + r.value, 0) / bRows.length : null;
          const aWins = aVal !== null && bVal !== null && aVal > bVal;
          const bWins = aVal !== null && bVal !== null && bVal > aVal;
          return \`<div class="compare-metric-row">
            <div class="compare-metric-label">\${v.label}</div>
            <div class="compare-metric-value left \${aWins ? 'winner' : ''}">\${aVal !== null ? aVal.toFixed(1) + ' ' + v.unit : '-'}</div>
            <div style="text-align:center; color:var(--sand); font-size:0.8rem;">vs</div>
            <div class="compare-metric-value right \${bWins ? 'winner' : ''}">\${bVal !== null ? bVal.toFixed(1) + ' ' + v.unit : '-'}</div>
          </div>\`;
        }).join('');
      } catch (e) {
        container.innerHTML = '<div class="empty-state" style="margin:1.5rem;">Comparison data temporarily unavailable.</div>';
      }
    }

    renderMood();
    loadComparison();
    if (typeof GlotempLandmarkPhotos !== 'undefined') {
      GlotempLandmarkPhotos.upgrade(document.getElementById('a-name'), CITY_A, 24);
      GlotempLandmarkPhotos.upgrade(document.getElementById('b-name'), CITY_B, 24);
    }
    GlotempCore.wireCityLinks(document);
    const lang = localStorage.getItem('glotemp-lang') || 'en';
    document.documentElement.lang = lang;
  </script>
  <script src="/cookie-consent.js" defer></script>
  <script src="/tempo-economy.js" defer></script>
</body>
</html>
`;
}

const outDir = path.join(__dirname, 'compare');
let count = 0;
pairs(topCities).forEach(([a, b]) => {
  const slug = `${a.slug}-vs-${b.slug}`;
  const dir = path.join(outDir, slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), pageHTML(a, b));
  count++;
});
console.log(`✅ Generated ${count} compare pages from top ${TOP_N} cities (C(${TOP_N},2) = ${(TOP_N * (TOP_N - 1)) / 2})`);
