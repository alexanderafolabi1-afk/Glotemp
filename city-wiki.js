// Glotemp x Wikipedia: a live "About <city>" panel sourced from the
// free, keyless Wikipedia REST API (CORS-enabled for browser use).
// Fetched client-side in the visitor's browser on every page load --
// never stored, never fabricated, never proxied through Glotemp's own
// infrastructure. Wikipedia has one general article per city, not a
// breakdown per Glotemp vertical, so this renders once per city page.
(function () {
  const API_BASE = 'https://en.wikipedia.org/api/rest_v1/page/summary/';
  // ACTION_API is declared once, further down in this same closure,
  // where loadVerticalContext's extracts lookup already uses it.

  // Second-tier image lookup, same free/keyless Wikipedia source as
  // fetchSummary above -- just a different endpoint (MediaWiki's own
  // action API rather than the REST summary one). Used only when the
  // summary's own `thumbnail` field comes back empty: a smaller article
  // can still have a real representative image (pageimages' own
  // heuristic looks beyond the infobox), and `redirects=1` catches
  // alternate/former names the plain summary lookup above missed.
  // `origin=*` is the documented client-side CORS workaround for this
  // endpoint (it isn't CORS-enabled by default the way the REST API is).
  async function fetchPageImage(title) {
    if (!title) return null;
    try {
      const url = `${ACTION_API}?action=query&format=json&origin=*&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=1200&titles=${encodeURIComponent(title)}`;
      const resp = await fetch(url);
      if (!resp.ok) return null;
      const data = await resp.json();
      const pages = data && data.query && data.query.pages;
      if (!pages) return null;
      const page = Object.values(pages)[0];
      return (page && page.thumbnail && page.thumbnail.source) || null;
    } catch (e) {
      return null;
    }
  }

  async function fetchSummary(title) {
    const resp = await fetch(API_BASE + encodeURIComponent(title), {
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    if (!data || data.type === 'disambiguation') return null;
    return data;
  }

  // Use the verified article title where the display name is ambiguous
  // (e.g. "Hue" is the colour article).
  function titleFor(cityName, country) {
    const core = window.GlotempCore;
    return core && core.wikiTitleForName ? core.wikiTitleForName(cityName, country) : cityName;
  }

  // Same title-then-title,country fallback as loadCityWiki, memoized so
  // the per-vertical fallback pass below can reuse the same fetch
  // instead of re-requesting Wikipedia once per empty vertical.
  const summaryCache = new Map();
  function getSummaryCached(cityName, country) {
    const key = `${cityName}|${country || ''}`;
    if (summaryCache.has(key)) return summaryCache.get(key);
    const promise = (async () => {
      let data = await fetchSummary(titleFor(cityName, country));
      if (!data && country) data = await fetchSummary(`${cityName}, ${country}`);
      return data;
    })();
    summaryCache.set(key, promise);
    return promise;
  }

  function escapeHTML(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function renderLoading(container) {
    container.innerHTML = '<p class="wiki-status">Loading from Wikipedia&hellip;</p>';
  }

  function renderError(container, cityName) {
    container.innerHTML = `<p class="wiki-status">Couldn't load a Wikipedia summary for ${escapeHTML(cityName)} right now.</p>`;
  }

  function renderSummary(container, data, cityName) {
    const pageUrl = (data.content_urls && data.content_urls.desktop && data.content_urls.desktop.page) || '#';
    const img = data.thumbnail
      ? `<a class="wiki-image-link" href="${escapeHTML(pageUrl)}" target="_blank" rel="noopener noreferrer">
           <img class="wiki-image" src="${escapeHTML(data.thumbnail.source)}" alt="${escapeHTML(cityName)}" loading="lazy" decoding="async">
         </a>`
      : '';
    const extract = data.extract
      ? `<p class="wiki-extract">${escapeHTML(data.extract)}</p>`
      : '<p class="wiki-extract wiki-status">No summary available for this city yet.</p>';

    container.innerHTML = `
      <div class="wiki-panel-body${img ? '' : ' no-image'}">
        ${img}
        <div class="wiki-text">
          ${extract}
          <a class="wiki-source-link" href="${escapeHTML(pageUrl)}" target="_blank" rel="noopener noreferrer">Read more on Wikipedia &rarr;</a>
        </div>
      </div>
      <p class="wiki-attribution">Summary${img ? ' and image' : ''} via Wikipedia, CC BY-SA 4.0.</p>
    `;
  }

  // cityName is tried first, then "cityName, country" as a fallback for
  // titles Wikipedia disambiguates by country (e.g. smaller cities that
  // share a name with somewhere better-known).
  async function loadCityWiki(cityName, country) {
    const container = document.getElementById('city-wiki-panel');
    if (!container || !cityName) return;
    renderLoading(container);
    try {
      const data = await getSummaryCached(cityName, country);
      if (!data) {
        renderError(container, cityName);
        return;
      }
      renderSummary(container, data, cityName);
    } catch (e) {
      renderError(container, cityName);
    }
  }

  // ===== Per-vertical context =====
  // The lead summary above is one general panel. Glotemp's 12 verticals
  // don't exist as a breakdown on Wikipedia, but several DO correspond to
  // a real section most city articles actually carry (an "Economy"
  // heading, a "Sports" heading, and so on). This fetches the FULL
  // article once per city (explaintext + section markers via the action
  // API, which is free, keyless, and CORS-enabled with origin=*), and
  // hands each vertical the real excerpt if -- and only if -- a matching
  // section genuinely exists. No match, no forced content: several
  // verticals (fashion, pulse, sport in a small city with no dedicated
  // section) will legitimately render nothing here, same honesty rule as
  // every empty state elsewhere on the site.
  const ACTION_API = 'https://en.wikipedia.org/w/api.php';

  const VERTICAL_SECTIONS = {
    finance: ['Economy'],
    work: ['Economy'],
    tech: ['Economy'],
    property: ['Real estate', 'Housing', 'Economy'],
    education: ['Education'],
    sport: ['Sports', 'Sport'],
    entertainment: ['Culture', 'Arts and entertainment', 'Arts'],
    fashion: [],
    food: ['Cuisine', 'Food'],
    health: ['Healthcare', 'Health'],
    transport: ['Transportation', 'Transport', 'Infrastructure'],
    pulse: [],
  };

  function parseSections(extract) {
    const sections = new Map();
    let current = 'introduction';
    let buffer = [];
    const flush = () => {
      const text = buffer.join('\n').trim();
      if (text) sections.set(current, text);
      buffer = [];
    };
    extract.split('\n').forEach((line) => {
      const m = line.match(/^==\s*([^=]+?)\s*==$/);
      if (m) {
        flush();
        current = m[1].trim().toLowerCase();
      } else {
        buffer.push(line);
      }
    });
    flush();
    return sections;
  }

  async function fetchFullSections(title) {
    const url = `${ACTION_API}?action=query&prop=extracts&explaintext=1&exsectionformat=wiki&redirects=1&titles=${encodeURIComponent(title)}&format=json&origin=*`;
    const resp = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!resp.ok) return null;
    const data = await resp.json();
    const pages = data && data.query && data.query.pages;
    if (!pages) return null;
    const page = Object.values(pages)[0];
    if (!page || page.missing !== undefined || !page.extract) return null;
    return parseSections(page.extract);
  }

  const sectionsCache = new Map();
  function getSectionsCached(cityName, country) {
    const key = `${cityName}|${country || ''}`;
    if (sectionsCache.has(key)) return sectionsCache.get(key);
    const promise = (async () => {
      let sections = await fetchFullSections(titleFor(cityName, country));
      if (!sections && country) sections = await fetchFullSections(`${cityName}, ${country}`);
      return sections;
    })();
    sectionsCache.set(key, promise);
    return promise;
  }

  function findSection(sections, candidates) {
    for (const c of candidates) {
      const hit = sections.get(c.toLowerCase());
      if (hit) return { heading: c, text: hit };
    }
    return null;
  }

  function trimExcerpt(text, maxLen) {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (clean.length <= maxLen) return clean;
    let cut = clean.slice(0, maxLen);
    const lastStop = cut.lastIndexOf('. ');
    if (lastStop > maxLen * 0.5) cut = cut.slice(0, lastStop + 1);
    return cut.trim() + (cut.endsWith('.') ? '' : '…');
  }

  async function loadVerticalContext(cityName, country, verticalSlug) {
    const candidates = VERTICAL_SECTIONS[verticalSlug];
    const mount = document.getElementById(`${verticalSlug}-context`);
    if (!mount || !candidates || !candidates.length || !cityName) return;
    try {
      const sections = await getSectionsCached(cityName, country);
      if (!sections) return;
      const match = findSection(sections, candidates);
      if (!match) return;
      const excerpt = trimExcerpt(match.text, 560);
      if (!excerpt) return;
      mount.insertAdjacentHTML('beforeend', `
        <div class="context-block context-wikipedia">
          <span class="context-tag">From Wikipedia &middot; ${escapeHTML(match.heading)}</span>
          <p class="context-fact">${escapeHTML(excerpt)}</p>
        </div>
      `);
      if (window.GlotempCore) GlotempCore.reconcileVerticalOrder(verticalSlug);
    } catch (e) { /* no match is a valid, honest state -- render nothing */ }
  }

  function loadAllVerticalContexts(cityName, country, verticalSlugs) {
    return Promise.all(
      (verticalSlugs || Object.keys(VERTICAL_SECTIONS)).map((v) => loadVerticalContext(cityName, country, v))
    );
  }

  // Some verticals (Fashion, Pulse) have no real per-vertical source at
  // all -- no matching Wikipedia section, no World Bank indicator -- so
  // they'd otherwise render completely empty on every single city. Once
  // the section-specific and World Bank passes have both had their turn,
  // this fills whatever's left with the general Wikipedia lead summary
  // (the same real, sourced text already fetched for the top-of-page
  // panel), honestly labeled as general city context rather than
  // pretending to be vertical-specific data. If Wikipedia genuinely has
  // nothing for this city either, the vertical stays empty -- still no
  // invented content, just a narrower set of cities that hit it.
  async function fillEmptyVerticalContexts(cityName, country, verticalSlugs) {
    if (!cityName) return;
    const targets = (verticalSlugs || []).filter((v) => {
      const mount = document.getElementById(`${v}-context`);
      return mount && mount.children.length === 0;
    });
    if (!targets.length) return;
    try {
      const data = await getSummaryCached(cityName, country);
      if (!data || !data.extract) return;
      const excerpt = trimExcerpt(data.extract, 420);
      if (!excerpt) return;
      targets.forEach((v) => {
        const mount = document.getElementById(`${v}-context`);
        if (!mount || mount.children.length > 0) return;
        mount.insertAdjacentHTML('beforeend', `
          <div class="context-block context-wikipedia context-general">
            <span class="context-tag">About ${escapeHTML(cityName)} &middot; Wikipedia</span>
            <p class="context-fact">${escapeHTML(excerpt)}</p>
          </div>
        `);
        if (window.GlotempCore) GlotempCore.reconcileVerticalOrder(v);
      });
    } catch (e) { /* still no invented content -- just leave it empty */ }
  }

  // Same cached promise as loadCityWiki/getSummaryCached above -- whichever
  // caller (this or the "About this city" panel) runs first is the only
  // one that ever hits the network; the other just reads the resolved
  // value. Used by city-header-photo.js to reuse the exact same image.
  const pageImageCache = new Map();
  function fetchPageImageCached(title) {
    if (!title) return Promise.resolve(null);
    if (pageImageCache.has(title)) return pageImageCache.get(title);
    const promise = fetchPageImage(title);
    pageImageCache.set(title, promise);
    return promise;
  }

  async function getCityImageUrl(cityName, country) {
    if (!cityName) return null;
    try {
      const data = await getSummaryCached(cityName, country);
      if (data && data.thumbnail && data.thumbnail.source) return data.thumbnail.source;
      // Summary resolved (or didn't) with no thumbnail -- try the more
      // forgiving pageimages endpoint before giving up. Prefer the title
      // Wikipedia itself resolved to (follows redirects/disambiguation
      // already), then the plain city name, then "City, Country".
      const resolvedTitle = data && data.title;
      const title = titleFor(cityName, country);
      let img = await fetchPageImageCached(resolvedTitle || title);
      if (!img && resolvedTitle && resolvedTitle !== title) {
        img = await fetchPageImageCached(title);
      }
      if (!img && country) {
        img = await fetchPageImageCached(`${cityName}, ${country}`);
      }
      return img || null;
    } catch (e) {
      return null;
    }
  }

  window.GlotempWiki = {
    loadCityWiki,
    loadVerticalContext,
    loadAllVerticalContexts,
    fillEmptyVerticalContexts,
    getCityImageUrl,
    _renderSummary: renderSummary,
    _renderError: renderError,
  };
})();
