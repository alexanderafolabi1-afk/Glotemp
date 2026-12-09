# Security headers for glo-temp.com

**Status (Dec 2026 audit):** the live site sends none of: HSTS, `X-Content-Type-Options`,
`Referrer-Policy`, `Permissions-Policy`, CSP, framing protection. GitHub Pages cannot add
response headers, but Cloudflare sits in front of it, so add them there.

## Apply (Cloudflare dashboard, ~5 minutes)
1. Cloudflare > glo-temp.com > **Rules > Transform Rules > Modify Response Header > Create rule**.
2. "When incoming requests match": *All incoming requests*.
3. **Set static** each header from `_headers` (the `/*` block). Do the CSP as
   `Content-Security-Policy-Report-Only` first.
4. Also enable **SSL/TLS > Edge Certificates > Always Use HTTPS** and, once happy, HSTS there.
5. Cache: GitHub Pages sends `cache-control: max-age=600` for everything. Add a second rule /
   Cache Rule giving `/assets/*`, `/city-media/*`, `/og/*` a long edge+browser TTL (images are
   versioned by hand, so use a month, or add a `?v=` when replacing artwork).

## CSP rollout
- Report-only first; open DevTools console on `/`, a city page, `/explore`, `/developers`,
  `/account` and check for violations.
- `connect-src` list was built from every host the client code calls (Supabase, Open-Meteo,
  Wikipedia/Wikimedia, radio-browser mirrors, Jolpica, TheSportsDB, Overpass, World Bank,
  Openverse, Mixcloud). Radio streams are arbitrary https hosts, hence `media-src https:`.
- `'unsafe-inline'` is required until inline `<script>` blocks are moved to files.
- Remove `https://cdn.jsdelivr.net` if present - the only use (twemoji) was removed on the branch.

## Not fixable from the repo
Headers cannot be set per-page from HTML on GitHub Pages (only `<meta http-equiv>` CSP, which
cannot do `frame-ancestors`, report-only, or HSTS). If Cloudflare is not an option, moving the
static site to Cloudflare Pages or Netlify makes `_headers` work as-is.
