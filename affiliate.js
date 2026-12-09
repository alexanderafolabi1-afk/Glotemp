/* Glotemp affiliate link decorator.
 *
 * ONE place to switch on affiliate tracking. Until a partner's `value` (or
 * `wrap`) below is filled in, this script changes NOTHING: links stay exactly
 * as they are today (plain, un-tracked, earning no commission).
 *
 * HOW TO USE (owner / whoever holds the programme accounts)
 *   1. Join the programme (Booking.com via its partner hub/Awin, Skyscanner,
 *      OpenTable and GetYourGuide via their networks, etc.).
 *   2. Put the ID they give you in `value`, and confirm the query-parameter
 *      NAME in `param` against the programme's own docs -- the names below
 *      are the commonly documented ones, NOT verified against your accounts.
 *      If a network issues wrapped/redirect links instead (Awin, Impact,
 *      Travelpayouts), set `wrap` to the tracking URL with {url} where the
 *      destination goes, e.g.
 *        'https://www.awin1.com/cread.php?awinmid=XXXX&awinaffid=YYYY&ued={url}'
 *   3. Done. Every outbound travel link on the homepage and the 300 city pages
 *      (static or built by JS, including the spin/showcase rows) is covered,
 *      and is marked rel="sponsored noopener noreferrer" so search engines and
 *      readers can tell it is commercial.
 *
 * Remember a visible affiliate disclosure is required in the UK (ASA/CAP
 * code, CMA guidance) -- see REPORT-Glotemp.md.
 */
(function () {
  'use strict';

  var PARTNERS = {
    'booking.com':      { param: 'aid',        value: '', wrap: '' },
    'skyscanner.net':   { param: 'associateid', value: '', wrap: '' },
    'skyscanner.com':   { param: 'associateid', value: '', wrap: '' },
    'opentable.com':    { param: 'ref',        value: '', wrap: '' },
    'getyourguide.com': { param: 'partner_id', value: '', wrap: '' },
    'kayak.com':        { param: 'a',          value: '', wrap: '' }
  };

  function partnerFor(host) {
    host = host.replace(/^www\./, '');
    for (var k in PARTNERS) {
      if (host === k || host.slice(-(k.length + 1)) === '.' + k) return PARTNERS[k];
    }
    return null;
  }

  function decorate(a) {
    var href = a.getAttribute('href');
    if (!href || href.indexOf('http') !== 0) return;
    var u;
    try { u = new URL(href); } catch (e) { return; }
    var p = partnerFor(u.hostname);
    if (!p) return;
    if (!p.value && !p.wrap) return;                 // not configured: leave untouched
    if (a.getAttribute('data-affiliate-src') === href) return; // already ours
    var out;
    if (p.wrap) {
      if (href.indexOf(p.wrap.split('{url}')[0]) === 0) return;
      out = p.wrap.replace('{url}', encodeURIComponent(href));
    } else {
      if (u.searchParams.has(p.param)) return;
      u.searchParams.set(p.param, p.value);
      out = u.toString();
    }
    a.setAttribute('data-affiliate-src', out);
    a.setAttribute('href', out);
    a.setAttribute('rel', 'sponsored noopener noreferrer');
    if (!a.getAttribute('target')) a.setAttribute('target', '_blank');
  }

  function run(root) {
    var list = (root || document).querySelectorAll('a[href^="http"]');
    for (var i = 0; i < list.length; i++) decorate(list[i]);
  }

  function start() {
    run(document);
    // Links are (re)written by JS after load (city changes, spin, showcase).
    if (window.MutationObserver) {
      new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          var m = muts[i];
          if (m.type === 'attributes') { if (m.target.tagName === 'A') decorate(m.target); }
          else if (m.addedNodes) {
            for (var j = 0; j < m.addedNodes.length; j++) {
              var n = m.addedNodes[j];
              if (n.nodeType !== 1) continue;
              if (n.tagName === 'A') decorate(n); else if (n.querySelectorAll) run(n);
            }
          }
        }
      }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['href'] });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
