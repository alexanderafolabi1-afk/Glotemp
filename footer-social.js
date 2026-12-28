// Footer social links: Instagram + X.
//
// Two structurally different footer patterns exist across this site --
// a plain <footer class="footer glass"><p>...</p> chain, and a wrapped
// <footer class="footer glass-card"><div class="footer-content">...
// variant used by the vertical pages and the city template -- and
// neither is behind a shared function or constant; every page and
// generator types its footer markup out independently. Rather than add
// the icon markup in yet another (now thirty-plus) places, this mounts
// once, at runtime, wherever a footer actually is -- the one thing this
// site's nav-component.js already does for the header, applied here for
// the same reason: the next time an icon needs to change, this is the
// only file that changes.
(function () {
  var LINKS = [
    {
      name: 'Instagram',
      url: 'https://www.instagram.com/glo_temp?igsh=MWRpaWdybHc0bG4zMw%3D%3D&utm_source=qr',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<rect x="3" y="3" width="18" height="18" rx="5"/>' +
        '<circle cx="12" cy="12" r="4"/>' +
        '<circle cx="17.3" cy="6.7" r="0.9" fill="currentColor" stroke="none"/>' +
        '</svg>',
    },
    {
      name: 'X',
      url: 'https://x.com/glotempo?s=11',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">' +
        '<path d="M4.5 4.5l15 15M19.5 4.5l-15 15"/>' +
        '</svg>',
    },
  ];

  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function mount() {
    var footer = document.querySelector('footer.footer');
    if (!footer || footer.querySelector('.footer-social')) return;

    var row = document.createElement('p');
    row.className = 'footer-social';
    row.innerHTML = LINKS.map(function (l) {
      return '<a class="footer-social-link" href="' + esc(l.url) + '" target="_blank" rel="noopener" aria-label="Glo-Temp on ' + esc(l.name) + '">' + l.svg + '</a>';
    }).join('');

    // Both footer patterns end in a .footer-lang-row paragraph -- placing
    // the icons directly before it keeps them the last content line
    // ahead of the language switcher, in every variant, without needing
    // to know which of the two structures a given page uses.
    var langRow = footer.querySelector('.footer-lang-row');
    if (langRow) footer.insertBefore(row, langRow);
    else footer.appendChild(row);
  }

  // A quiet, permanent partner/advertising entry point -- same real
  // marketing@ address already used on the About page's Contact section,
  // just also reachable from every footer sitewide, mounted the same
  // runtime way as the icons above.
  function mountPartnerLink() {
    var footer = document.querySelector('footer.footer');
    if (!footer || footer.querySelector('.footer-partner-link')) return;

    var p = document.createElement('p');
    p.className = 'small-print footer-partner-row';
    p.innerHTML = '<a href="mailto:marketing@glo-temp.com?subject=Partnering%20with%20Glo-Temp" class="contact-link footer-partner-link">Partner with this instrument</a>';

    var langRow = footer.querySelector('.footer-lang-row');
    if (langRow) footer.insertBefore(p, langRow);
    else footer.appendChild(p);
  }

  // Privacy and Terms links: the homepage footer has them, but the city
  // and vertical footers did not. Added at runtime, only where missing,
  // so no page gets them twice.
  function mountLegalLinks() {
    var footer = document.querySelector('footer.footer');
    if (!footer || footer.querySelector('a[href^="/privacy"]')) return;
    var p = document.createElement('p');
    p.className = 'small-print footer-legal-row';
    p.innerHTML = '<a href="/privacy">Privacy Policy</a> | <a href="/terms">Terms of Service</a>';
    var social = footer.querySelector('.footer-social');
    var langRow = footer.querySelector('.footer-lang-row');
    var before = social || langRow;
    if (before) footer.insertBefore(p, before);
    else footer.appendChild(p);
  }

  // The language switcher lives in app.js. Pages that don't load it have
  // no translations, so the button did nothing there. Hide it on those
  // pages and keep the document language as English, which is what the
  // page actually shows.
  function tidyLanguageSwitch() {
    if (document.querySelector('script[src^="/app.js"]')) return;
    var row = document.querySelector('footer.footer .footer-lang-row');
    if (row) row.style.display = 'none';
    document.documentElement.lang = 'en';
  }


  // Partner / sponsorship pathway on every vertical, city, rankings and
  // compare surface, so a brand or local venue browsing any city or
  // vertical can see how to sponsor it. One quiet editorial strip placed
  // just before the footer; links to /partners/.
  function partnerContext() {
    var path = window.location.pathname;
    var names = { pulse: 'Pulse', tech: 'Tech', finance: 'Finance', work: 'Work', property: 'Property', education: 'Education', sport: 'Sport', entertainment: 'Entertainment', fashion: 'Fashion', food: 'Food', health: 'Health', transport: 'Transport' };
    var m;
    if ((m = path.match(/^\/cities\/([^\/]+)\/([a-z]+)\/?$/)) && names[m[2]]) {
      return { kicker: names[m[2]] + ' vertical', text: 'Run a venue, brand or local business that belongs in this city\u2019s ' + names[m[2]] + ' reading? Sponsor this vertical or this city and be seen by people deciding what to do here.' };
    }
    if (/^\/cities\/[^\/]+(\.html)?\/?$/.test(path)) {
      return { kicker: 'City partner', text: 'Represent a venue, brand, hotel or tourism board in this city? Sponsor this city\u2019s reading across its twelve verticals.' };
    }
    if ((m = path.match(/^\/verticals\/([a-z]+)(\.html)?\/?$/)) && names[m[1]]) {
      return { kicker: names[m[1]] + ' vertical', text: 'Brands and local venues can sponsor the ' + names[m[1]] + ' vertical and appear alongside the cities people compare here.' };
    }
    if (/^\/verticals\/?$/.test(path)) {
      return { kicker: 'Twelve verticals', text: 'Each of the twelve verticals is open to partners. Sponsor the vertical that fits your business, or a city you care about.' };
    }
    if (/^\/rankings(\/|$)/.test(path)) {
      return { kicker: 'Rankings partner', text: 'Brands and local venues can sponsor a vertical ranking or a city on the register and be seen by people comparing where to go.' };
    }
    if (/^\/compare(\/|$)/.test(path)) {
      return { kicker: 'Comparison partner', text: 'Reach people weighing one city against another. Sponsor a city or a vertical and appear where the decision is made.' };
    }
    return null;
  }

  function mountPartnerPathway() {
    var ctx = partnerContext();
    if (!ctx || document.getElementById('gt-partner-pathway')) return;
    var footer = document.querySelector('footer.footer');
    if (!footer || !footer.parentNode) return;
    var box = document.createElement('aside');
    box.id = 'gt-partner-pathway';
    box.className = 'gt-partner-pathway';
    box.setAttribute('aria-label', 'Partner with Glo-Temp');
    var kicker = document.createElement('p');
    kicker.className = 'gt-partner-pathway-kicker';
    kicker.textContent = 'Glo-Temp Partners \u00b7 ' + ctx.kicker;
    var text = document.createElement('p');
    text.className = 'gt-partner-pathway-text';
    text.textContent = ctx.text;
    var links = document.createElement('p');
    links.className = 'gt-partner-pathway-links';
    var a = document.createElement('a');
    a.href = '/partners/';
    a.className = 'gt-partner-pathway-btn';
    a.textContent = 'Partner or sponsor \u2192';
    var b = document.createElement('a');
    b.href = '/suggest-city/';
    b.className = 'gt-partner-pathway-link';
    b.textContent = 'Add your city \u2192';
    links.appendChild(a);
    links.appendChild(b);
    box.appendChild(kicker);
    box.appendChild(text);
    box.appendChild(links);
    footer.parentNode.insertBefore(box, footer);
  }

  function mountAll() {
    mount();
    mountPartnerLink();
    mountPartnerPathway();
    mountLegalLinks();
    tidyLanguageSwitch();
  }

  window.addEventListener('load', tidyLanguageSwitch);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountAll);
  } else {
    mountAll();
  }
})();
