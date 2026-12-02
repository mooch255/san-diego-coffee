# sandiegocoffee.co — Claude Code Context

## Project Overview
A specialty coffee directory and interactive map for the [r/SanDiegoCoffeeBeans](https://reddit.com/r/SanDiegoCoffeeBeans) Reddit community. Hosted at **sandiegocoffee.co** on Netlify with GitHub-based auto-deploy. Features 200+ specialty cafes & roasters across 50+ San Diego neighborhoods, targeting "coffee data nerds" who want detailed roast profiles, brew methods, and visitor info — not just basic listings.

## Tech Stack
- **Frontend:** Plain HTML, CSS, JavaScript (no React/frameworks)
- **Hosting:** Netlify (GitHub integration, auto-deploy on push)
- **Database:** Google Sheets (lightweight backend)
- **Maps:** Google Maps API + Google Places API (legacy and new versions)
- **Photos:** Google Photos API
- **Community:** Reddit API (via Netlify serverless functions to handle CORS)
- **Local dev:** `netlify dev`
- **Version control:** GitHub Desktop + git CLI

## Key Architecture Decisions
- Google Sheets as database — intentionally simple, no complex DB systems
- Plain HTML/CSS/JS over React — easier to iterate and deploy
- Manual review process for community submissions — quality over automation
- Netlify serverless functions for any API calls that need CORS handling

## Data Flow
**Admin workflow — adding a new location:**
1. Admin panel → search for location → fill in form → Save (writes to Google Sheets including `placeId`)
2. `node sync-locations.js` — updates existing locations + auto-inserts new ones by fetching full data from Places API using `placeId`
3. `node migrate-photos.js` — downloads the hero photo for any location missing a local image
4. Test locally with `netlify dev`
5. Commit via GitHub Desktop and push → Netlify auto-deploys

**Admin workflow — editing an existing location:**
1. Admin panel → search → select existing location → edit form → Save (updates Google Sheets)
2. `node sync-locations.js` — merges updated `coffeeDetails` into `locations.js`
3. Commit and push

**Submission flow:** Community form → Google Sheets → manual review → publish

## Photos
- Location photos are **self-hosted** in `/images/locations/{id}.jpg` — no live Places API calls on page load
- Each location has a primary hero photo stored as `loc.localImage` in `locations.js`; some locations also have `loc.localImage2` and `loc.localImage3` for additional photos (`{id}b.jpg`, `{id}c.jpg`)
- `migrate-photos.js` handles downloading photos — safe to re-run, skips already-migrated locations
- Places photo references live in **`locations-photos.json`** (a build-time sidecar, `loc_XXX` → `[{name, widthPx, heightPx}]`), NOT in `locations.js`. Only `migrate-photos.js` reads or writes it; no page loads it at runtime. Commit it alongside `locations.js` — without it, `migrate-photos.js` re-fetches every reference from the Places API.
- For new locations added via admin, `migrate-photos.js` auto-fetches the photo reference from Places API using `placeId` if the sidecar has no entry for that id
- Location pages show the hero image + a "More photos on Google Maps ↗" link using the stored `placeId`

**To manually add a photo for a location:**
1. Find the location's `id` in `locations.js` (search by name, e.g. `loc_153`)
2. Drop any image into `/images/locations/` named `{id}.jpg` (e.g. `loc_153.jpg`)
3. Run `node migrate-photos.js` — detects the file and registers it in `locations.js` without any API calls
4. Commit and push

## Google Sheets Setup
- **Roasters** and **Cafes** tabs both require a `placeId` column header — the Apps Script maps payload fields to headers automatically, so no Apps Script changes are needed when adding new columns
- The Apps Script at `netlify/functions/admin-to-sheets.js` handles insert vs. update by matching on column A (`id`)

## Critical: 4-File Update Pattern
Whenever a **new data field/column** is added to Google Sheets, ALL FOUR of these files must be updated:
1. `admin-to-sheets.js` — add field to payload sent to Sheets
2. `admin.html` — add form field + include in payload
3. `sync-locations.js` — add field to `coffeeDetails` object
4. `location.html` — add display logic for the new field

Never update just one or two — all four must stay in sync.

## Critical: locations.js payload discipline
`locations.js` is loaded synchronously (render-blocking) by every map/location page, so its size is a direct page-load cost.

**Never add bulk, build-time-only data to `locations.js`.** Google Places photo tokens used to live there as `googlePhotos` and were ~80% of the gzipped payload every visitor downloaded — they're high-entropy opaque strings that don't compress, and no page ever read them. They now live in `locations-photos.json` (see Photos above). Removing that one field took the file from 352 KB to 69 KB gzipped (2026-07-15).

If a new field is build-time-only (used by node scripts, not by pages), put it in a sidecar JSON, not in `locations.js`. Fields that ARE read at runtime and must stay: `basicInfo`, `coffeeDetails`, `hours`, `localImage`/`localImage2`/`localImage3`, `googleData.placeId`, `googleRating`, `legacyData.originalDescription` (used for descriptions on map + location + wiki), `metadata.importDate` / `metadata.status`.

## Critical: map.html script load order
`markerclusterer.min.js` MUST be a plain synchronous `<script>` immediately before the Google Maps API tag at the end of `<body>`. **Do not give it `defer`, and do not move it back to `<head>`.**

The Maps API is `async` with `callback=initMap`, so it fires `initMap` as soon as it downloads — which can happen *before* deferred scripts execute. Because `createMarker()` builds markers with `map: null` and only the clusterer ever attaches them, a missing `markerClusterer` throws and yields the exact symptom of a permanent "Loading coffee locations..." spinner with zero pins. This was a real intermittent bug fixed 2026-07-15.

`initMap` now wraps its work in try/catch and a 10s watchdog (`showMapLoadError`) so any future failure shows an error card instead of an infinite spinner — keep both if you refactor it.

## Site Features
- Split-panel map interface (map + location cards)
- Geolocation-based sorting
- Neighborhood search with smart geographic detection (50+ San Diego areas)
- Location detail pages with photo galleries
- Online-only roaster support (no physical location required)
- Curated neighborhood + specialty **Guides** (`/guides`) with editorial picks and FAQs
- **@sdcoffeeguide drink ratings** (cortado + signature drink scores) displayed on individual location pages
- Per-neighborhood landing pages at `/neighborhoods/{slug}/` for SEO
- Admin tools for real-time data management
- Community submission forms
- News & Events page with structured data (JSON-LD)
- Reddit post integration from subreddit

## Environment Variables
(Check `.env` or Netlify dashboard for actual values — never commit secrets)
- `GOOGLE_PLACES_API_KEY` — used by `sync-locations.js` and `migrate-photos.js` for new location insertion and photo downloads
- Google Maps API key (hardcoded in `map.html`, `location.html`, `index.html` — move to env if rotating)
- Google Sheets API credentials / Apps Script URL
- Reddit API credentials

## Deployment
- **Never deploy frequently** — be mindful of Netlify build credits
- Always test with `netlify dev` locally before pushing
- Use GitHub Desktop or `git` CLI to commit and push
- Netlify auto-deploys on push to main branch

## Design Philosophy
- Editorial aesthetic inspired by publications like Eater
- Warm coffee-themed color palette
- Typography: Playfair Display (headings), clean sans-serif (body)
- Data-dense layouts for enthusiast audience
- Mobile-first responsive design (ongoing priority)

## Design System (redesign started 2026-12-01)
- **Backup of the pre-redesign site:** git tag `pre-redesign-2026-12-01` (also branch `backup/pre-redesign-2026-12-01`). To revert everything: `git checkout pre-redesign-2026-12-01 -- .`
- `css/tokens.css` holds the single set of colors, type, spacing, radius, shadow, motion and z-index variables. `css/base.css` holds the shared chrome (header, menu drawer, footer, newsletter, focus and reduced-motion). Every page links both before its own `<style>`. Use the tokens in new CSS instead of hardcoded hex, radius or shadow values.
- **Shared header, drawer and footer markup is generated by `node sync-chrome.js`.** Edit the templates in that script, never the copies in pages, then re-run it (`--check` reports drift). `generate-neighborhood-pages.js` calls it automatically. index.html and map.html keep their bespoke headers; the script only swaps their menu icon and drawer. When adding a new public page, add it to `PAGES` in `sync-chrome.js`.
- **Brand illustration kit** (`images/brand/`, from the r/SanDiegoCoffeeBeans logo): `bag-*` is the logo mark (drawer + footer only; the user tried it in the header next to the wordmark and rejected it as out of place), `cup-*` stands for specialty cafes, `grinder-*` for roasters, and `scene-*` is the full illustration. Never use the hand lettering as UI text. Accent colors from the kit: `--sd-blue` (cafes) and `--grinder-wood` (roasters).
- Icons: inline SVG with class `icon` (stroke style, `currentColor`), not emoji, for UI controls.

## Current Priorities / Known Work Areas
- Mobile optimization of split-panel interface
- Responsive design across all pages
- PWA capabilities (future consideration)
- "Been here" voting/tracking system (future consideration)
- Deeper Reddit community integration (future consideration)

## Community Context
- Co-moderated with a Reddit partner
- 500+ subreddit subscribers (grown in ~5 weeks)
- Content is community-submitted but editorially reviewed
- Reddit community is core to the project's identity

## Critical: News & Events 2-File Update Pattern
Whenever a **new item is added to `news.js`**, BOTH files must be updated:
1. `news.js` — add the item to `window.NEWS_ITEMS`
2. `news.html` — add a corresponding JSON-LD entry in the `<script type="application/ld+json">` block in `<head>`:
   - Use `@type: "Event"` for events (include `startDate`, `endDate`, `location`, `eventStatus`, `eventAttendanceMode`, `organizer`)
   - Use `@type: "NewsArticle"` for news items (include `headline`, `datePublished`, `url`, `image`, `description`, `publisher`, `author`)

Never add to `news.js` without updating the structured data in `news.html`.

## Analytics & Tracking
**Always add both snippets immediately after `<head>` on any new HTML page:**

```html
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-W1SW2S30PY"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-W1SW2S30PY');
</script>
<!-- Microsoft Clarity -->
<script type="text/javascript">
  (function(c,l,a,r,i,t,y){
    c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
    t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
    y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
  })(window, document, "clarity", "script", "w12ykvsrtj");
</script>
```

## Reddit Wiki Build Pipeline
The wiki is generated by `build_wiki.py` and pasted into the Reddit wiki editor manually.
- `wiki_single_page.html` — source template with all static content, changelog, and rendering JS
- `wiki_data.js` — **required, do not delete** — maps every `loc_XXX` to its wiki section; the directory rendering JS depends on it
- `build_wiki.py` — inlines both `locations.js` and `wiki_data.js` into the template → outputs `wiki_output.html`
- Roaster Stories list is hardcoded in `wiki_single_page.html` line ~35 — update when adding new highlights
- Location count and date are hardcoded in `wiki_single_page.html` — update manually when counts change
- `generate-wiki.js` has been deleted (was an unused alternative approach)

## Roaster Stories
`highlights.js` is hand-maintained. When adding a new roaster highlight:
1. Add entry to `highlights.js` (`window.highlights` array)
2. Add entry to the hardcoded `HIGHLIGHTS` list in `wiki_single_page.html` (~line 35)
3. Drop hero image at `/images/highlights/{id}.jpg`; body images use `-b.jpg`, `-c.jpg` suffix
- Image body suffix convention: `highlight_roaster-name-b.jpg` (hyphen before letter)

## Guides
Curated editorial collections rendered by `guide.html` (single-page template). Two types: `neighborhood` and `specialty`.
- `guides.js` — global `window.GUIDES` array; each entry has `id`, `type`, `title`, `displayTitle`, `subtitle`, `heroImage`, `excerpt`, `locationCount`, SEO fields, `about{}`, `quickStats{}`, `faq[]`, and `locations[]` (with `loc_XXX` ids + per-pick blurbs)
- `guides.html` — hub/listing page
- `guide.html` — template rendered for each guide via `?slug=` or `/guides/{slug}/` path
- Hero image at `/images/guides/{slug}-hero.jpg`; OG image at `/images/guides/{slug}-og.jpg` (optional, falls back to hero)
- `guide.html` keeps an inline `TITLES` map keyed by slug for Stage-1 SEO indexing — update it when adding a new guide (see SEO Critical Rules below)
- FAQs render as accordion + `FAQPage` JSON-LD for rich-result eligibility

**To add a new guide:** append to `guides.js`, drop hero image, update `TITLES` map in `guide.html`, add to `sitemap.xml`.

## SD Coffee Guide Ratings (`sdcoffeeguide.js`)
Hand-maintained drink ratings + review excerpts from the @sdcoffeeguide Instagram account, displayed inline on individual location pages.
- `window.SDCG_RATINGS` — object keyed by `loc_XXX` id
- Each entry: `cortadoRating` (1.0-10.0), `signatureDrinkName`, `signatureDrinkRating`, `reviewExcerpt` (3-4 sentences)
- Omit fields that aren't rated; `reviewExcerpt` is optional
- `location.html` reads this file and renders a ratings card when a match exists for the current location
- The `/guides/sdcoffeeguide` guide page also auto-derives its `locations[]`, `locationCount`, and `quickStats.totalPicks` from `SDCG_RATINGS` keys at runtime via `window.hydrateReviewerGuides()` in `guides.js`. Adding a key here automatically updates the guide list, hero count, and guides-listing card count — no `guides.js` edit needed. Script load order in `guide.html` and `guides.html` puts `sdcoffeeguide.js` BEFORE `guides.js` so hydration runs at parse time; do not reorder.
- To add a new spot's rating: append a new key with the `loc_XXX` id and fields. No other files need to change.
- The map's orange-dot SDCoffeeGuide markers come from `coffeeDetails.instagramReviewUrl` in `locations.js` (set via admin → Google Sheets → sync). The guide list comes from `SDCG_RATINGS` keys. These can briefly diverge if you add the IG URL in admin before adding the rating here — the canonical workflow is to do both in the same session.

## SEO Critical Rules

### JS-rendered template pages must have a synchronous head script
`location.html`, `highlight.html`, `blog-post.html`, and `guide.html` are single-file templates served for many URLs. Google crawls in two stages: Stage 1 (fast, raw HTML) and Stage 2 (slow, JS-rendered). If all 200 location pages have the same static `<title>`, Google treats them as duplicates and skips indexing them.

**Rule:** Any JS-rendered template page MUST have a small synchronous `<script>` (NOT deferred) in `<head>` that reads the URL slug/param and sets a unique `document.title` and meta description before deferred scripts load. The full JS enhancement can override it later — this is just an early placeholder. Place the script AFTER any tags it needs to update (e.g., after `<link rel="canonical" id="canonicalTag">`) so `querySelector`/`getElementById` calls resolve correctly during synchronous head parsing.

`guide.html` also keeps a small inline `TITLES` map keyed by slug for accurate per-guide titles in Stage 1 indexing — update this map when adding a new guide to `guides.js`.

The four pages already have this as of 2026-05-14. If adding a new template page that serves multiple URLs, add the same pattern.

### Edge function: server-side OG injection + legacy URL redirects
`netlify/edge-functions/og-meta.js` intercepts `/highlight.html`, `/blog-post.html`, `/location.html`, and `/locations/*` and does two things:

1. **301 redirects** legacy `loc_XXX` URLs (both `?id=loc_XXX` and `/locations/loc_XXX`) → canonical `/locations/{slug}`. Fixes "soft 404" reports in Google Search Console from duplicate URLs.
2. **Rewrites OG/Twitter/title/description meta tags** in the HTML response before it reaches the crawler. Reads `highlights.js` / `blog.js` / `locations.js` from the same origin at runtime (cached per edge instance) — no manual data duplication when adding new entries.

The slug-computation logic must stay in sync with `locationSlug()` in `location.html`. If you change slug rules in one, update the other.

Fails open: if data fetch fails, request passes through with default tags — never blocks the response. To add OG injection for a new template page type, add its path to `export const config = { path: [...] }` at the bottom of the file.

### Homepage OG image
- `/og-image.png` (1200×630, ~22KB) — stylized SD map with cup-pin markers + "San Diego's Coffee Directory · 200+ specialty cafes & roasters · 50+ neighborhoods" headline card
- Source: `og-image.svg` — keep as editable source of truth
- Re-export to PNG with `sharp` (already in devDependencies):
  ```
  node -e "require('sharp')('og-image.svg').resize(1200,630).png({quality:90}).toFile('og-image.png').then(i=>console.log(i))"
  ```
- All static pages reference `https://sandiegocoffee.co/og-image.png`. Per-page overrides for highlight/blog-post/location pages are handled by the edge function above.

### New static pages checklist
Every new standalone HTML page needs:
- Unique `<title>` tag (under 60 chars, includes location/brand name)
- Unique `<meta name="description">` (120–155 chars, descriptive)
- `<link rel="canonical" href="https://sandiegocoffee.co/PAGE.html">`
- GA + Clarity analytics snippets (see Analytics section above)
- Favicon `<link rel="icon" type="image/svg+xml" href="/favicon.svg">`
- If admin/private: `<meta name="robots" content="noindex, nofollow">`

### Sitemap
- `sync-locations.js` automatically updates location entries in `sitemap.xml` (regen handled by `generate-sitemap.js`, invoked from `sync-locations.js`)
- Location URLs in the sitemap use canonical slug form: `/locations/{slug}` (not legacy `?id=loc_XXX`)
- New highlights must be manually added to `sitemap.xml` (see existing entries for format: `highlight.html?id=highlight_slug`, priority 0.8, monthly)
- New blog posts must be manually added to `sitemap.xml` (see existing entries)
- New static pages must be manually added to `sitemap.xml`

### Per-neighborhood landing pages
Static `/neighborhoods/{slug}/index.html` pages exist for major neighborhoods (la-jolla, north-park, oceanside, etc.) — each is its own HTML file with unique title/description for SEO. Generated by `generate-neighborhood-pages.js` from `neighborhoods.js`. Re-run that script if you add a new neighborhood to the list or change the template.

### Validating SEO before deploying
After adding a new page type or template, use Google Search Console "URL Inspection" → "Test Live URL" to confirm:
- "Page title" shows the page-specific name (not the generic template title)
- "Meta description" is unique
- "Canonical URL" points to the correct clean URL

## Notes for Claude Code
- When modifying location data fields, always follow the 4-file update pattern above
- Prefer iterative, testable changes over large rewrites
- Check `netlify dev` compatibility before suggesting any build tool changes
- The Google Sheets sync is the source of truth for location data — don't hardcode location info into HTML
- Serverless functions live in the `netlify/functions/` directory
- `locations.js` contains `localImage` (and optionally `localImage2`, `localImage3`) fields per location pointing to `/images/locations/{id}.jpg` — do not replace these with live Places API photo URLs
- `sync-locations.js` both updates existing locations AND inserts new ones — new insertion requires `GOOGLE_PLACES_API_KEY` in `.env` and a `placeId` column in the Roasters/Cafes sheets
- Admin search fires on Enter key only (not on keystroke) to avoid excessive Places API calls
