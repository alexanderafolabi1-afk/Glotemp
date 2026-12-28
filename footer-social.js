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

  function mountAll() {
    mount();
    mountPartnerLink();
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
