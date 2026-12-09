#!/usr/bin/env node

// Generate sitemap.xml for every indexable URL on the site.
const fs = require('fs');
const { execSync } = require('child_process');

// Load cities data
const citiesDataContent = fs.readFileSync('./cities-data.js', 'utf8');
const citiesMatch = citiesDataContent.match(/const CITIES_DATA = \[([\s\S]*?)\];/);
if (!citiesMatch) {
  console.error('Could not parse CITIES_DATA');
  process.exit(1);
}

const citiesPart = citiesMatch[1];
const cityLines = citiesPart.split('\n').filter(l => l.includes('{ slug:'));

const cities = cityLines.map(line => {
  const match = line.match(/\{ slug: '([^']+)'.*rank: (\d+)/);
  if (!match) return null;
  return { slug: match[1], rank: parseInt(match[2], 10) };
}).filter(Boolean);

console.log(`Building sitemap for ${cities.length} cities...`);

const VERTICALS = ['pulse', 'tech', 'finance', 'work', 'property', 'education', 'sport', 'entertainment', 'fashion', 'food', 'health', 'transport'];
const TOP_N = 30;
const topCities = cities.filter(c => c.rank <= TOP_N).sort((a, b) => a.slug.localeCompare(b.slug));

function comparePairs(list) {
  const out = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) out.push(`${list[i].slug}-vs-${list[j].slug}`);
  }
  return out;
}

// Base URLs
const urls = [
  { loc: 'https://glo-temp.com/', priority: '1.0', changefreq: 'daily' },
  { loc: 'https://glo-temp.com/explore', priority: '0.9', changefreq: 'daily' },
  { loc: 'https://glo-temp.com/about', priority: '0.8', changefreq: 'weekly' },
  { loc: 'https://glo-temp.com/feed', priority: '0.9', changefreq: 'daily' },
  { loc: 'https://glo-temp.com/developers', priority: '0.7', changefreq: 'weekly' },
  { loc: 'https://glo-temp.com/gem', priority: '0.6', changefreq: 'daily' },
  { loc: 'https://glo-temp.com/methodology', priority: '0.5', changefreq: 'monthly' },
  { loc: 'https://glo-temp.com/movers', priority: '0.7', changefreq: 'daily' },
  { loc: 'https://glo-temp.com/partners', priority: '0.5', changefreq: 'monthly' },
  { loc: 'https://glo-temp.com/verticals', priority: '0.8', changefreq: 'weekly' },
  { loc: 'https://glo-temp.com/privacy', priority: '0.3', changefreq: 'monthly' },
  { loc: 'https://glo-temp.com/terms', priority: '0.3', changefreq: 'monthly' },
  { loc: 'https://glo-temp.com/blog', priority: '0.6', changefreq: 'weekly' },
  { loc: 'https://glo-temp.com/creators', priority: '0.5', changefreq: 'monthly' },
  { loc: 'https://glo-temp.com/suggest-city', priority: '0.4', changefreq: 'monthly' },
];

// Vertical ranking pages (verticals/<v>.html -- the detail page) and
// /rankings/<v>/ -- the live league table
VERTICALS.forEach(v => {
  urls.push({ loc: `https://glo-temp.com/verticals/${v}`, priority: '0.8', changefreq: 'daily' });
  urls.push({ loc: `https://glo-temp.com/rankings/${v}/`, priority: '0.85', changefreq: 'daily' });
});

// City profile pages
cities.forEach(city => {
  urls.push({ loc: `https://glo-temp.com/cities/${city.slug}`, priority: '0.8', changefreq: 'daily' });
});

// City x vertical pages
cities.forEach(city => {
  VERTICALS.forEach(v => {
    urls.push({ loc: `https://glo-temp.com/cities/${city.slug}/${v}/`, priority: '0.6', changefreq: 'daily' });
  });
});

// Compare pages
comparePairs(topCities).forEach(slug => {
  urls.push({ loc: `https://glo-temp.com/compare/${slug}/`, priority: '0.7', changefreq: 'weekly' });
});

// No per-page last-changed date is tracked anywhere in this stack --
// pages are regenerated in bulk on each build regardless of whether that
// specific city/vertical actually changed. This is honestly a build
// timestamp, not per-page freshness data, and is applied identically to
// every URL for that reason -- it tells a crawler "this sitemap was
// produced at this time," nothing more specific than that.

// ---- lastmod: real last-change dates, from git history -------------------
// Previously every URL carried the same BUILD_TIMESTAMP (the moment this
// script ran), which tells crawlers nothing and trains them to ignore the
// field. Now each URL's <lastmod> is the date of the last commit that
// touched the file that serves it. A URL whose file can't be found, or a
// checkout with no history (e.g. a depth-1 CI clone), gets NO <lastmod>
// rather than a made-up one. In CI use actions/checkout with fetch-depth: 0.
const lastCommit = new Map();
try {
  const log = execSync('git log --format=@%cI --name-only', { maxBuffer: 512 * 1024 * 1024 }).toString();
  let when = null;
  for (const line of log.split('\n')) {
    if (line.startsWith('@')) { when = line.slice(1); continue; }
    if (line && when && !lastCommit.has(line)) lastCommit.set(line, when);
  }
} catch (e) {
  console.warn('Could not read git history; sitemap will have no <lastmod>:', e.message);
}
const missing = [];
function lastmodFor(loc) {
  const p = loc.replace('https://glo-temp.com', '').replace(/^\//, '').replace(/\/$/, '');
  const candidates = p === '' ? ['index.html'] : [`${p}/index.html`, `${p}.html`];
  for (const c of candidates) if (lastCommit.has(c)) return lastCommit.get(c);
  missing.push(loc);
  return null;
}


// Generate sitemap XML
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:mobile="http://www.google.com/schemas/sitemap-mobile/1.0"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.map(url => {
  const lm = lastmodFor(url.loc);
  return `  <url>
    <loc>${url.loc}</loc>${lm ? `
    <lastmod>${lm}</lastmod>` : ''}
  </url>`;
}).join('\n')}
</urlset>`;

fs.writeFileSync('./sitemap.xml', sitemapXml);
if (missing.length) console.warn(`⚠️  ${missing.length} URLs have no source file / history, emitted without <lastmod>, e.g. ${missing.slice(0, 3).join(', ')}`);
console.log(`✅ Generated sitemap with ${urls.length} URLs`);
console.log(`   - 1 home page`);
console.log(`   - 9 top-level pages (explore, about, feed, gem, methodology, movers, verticals, privacy, terms)`);
console.log(`   - ${VERTICALS.length} vertical detail pages + ${VERTICALS.length} ranking pages`);
console.log(`   - ${cities.length} city profile pages`);
console.log(`   - ${cities.length * VERTICALS.length} city x vertical pages`);
console.log(`   - ${comparePairs(topCities).length} compare pages (top ${TOP_N} cities)`);
