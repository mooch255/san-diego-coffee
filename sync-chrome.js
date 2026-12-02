#!/usr/bin/env node
/**
 * sync-chrome.js — writes the shared site chrome into every public page.
 *
 *   node sync-chrome.js            # update all pages
 *   node sync-chrome.js --check    # report pages that are out of sync (exit 1)
 *
 * What it owns (edit the templates below, never the copies in pages):
 *   - <link> tags for /css/tokens.css and /css/base.css (inserted before the
 *     page's first <style>, so page CSS can still override while migrating)
 *   - the content-page <header class="site-header"> (keeps each page's
 *     subtitle text and id, e.g. guide.html's #headerSubtitle)
 *   - the menu button icon on every page (incl. index.html / map.html, whose
 *     headers are bespoke and otherwise left alone)
 *   - the <nav class="nav-dropdown"> drawer (active link derived per page)
 *   - the <footer class="site-footer"> + newsletter script
 *
 * Safe to re-run: every step is idempotent. generate-neighborhood-pages.js
 * calls run() after it writes pages, so regenerated pages stay in sync.
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;

const PAGES = [
  'index.html', 'map.html', 'location.html', 'guide.html', 'guides.html',
  'news.html', 'highlight.html', 'blog-post.html', 'blog.html', 'about.html',
  'submit.html', 'roaster-highlights.html', 'privacy.html', '404.html',
];

// Pages whose <header> is bespoke (hero overlay on index, compact bar on map).
const BESPOKE_HEADER = new Set(['index.html', 'map.html']);
// Pages that intentionally have no footer (full-screen map).
const NO_FOOTER = new Set(['map.html']);

const NAV_LINKS = [
  ['/index.html', 'Home', ['index.html']],
  ['/map.html', 'Explore Map', ['map.html', 'location.html']],
  ['/submit.html', 'Add a Spot', ['submit.html']],
  ['/roaster-highlights.html', 'Roaster Stories', ['roaster-highlights.html', 'highlight.html']],
  ['/blog.html', 'Blog', ['blog.html', 'blog-post.html']],
  ['/news.html', 'News &amp; Events', ['news.html']],
  ['/guides.html', 'Guides', ['guides.html', 'guide.html', 'neighborhood']],
  ['/about.html', 'About', ['about.html']],
];

const ICON_MENU = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10"/></svg>';
const ICON_CLOSE = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const SVG_REDDIT = '<svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20" aria-hidden="true"><path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 0 0-.232-.095z"/></svg>';
const SVG_INSTAGRAM = '<svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20" aria-hidden="true"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z"/></svg>';

const CSS_LINKS = '<link rel="stylesheet" href="/css/tokens.css">\n    <link rel="stylesheet" href="/css/base.css">\n    ';

function menuButton() {
  return `<button class="nav-toggle" id="navToggle" aria-label="Open navigation menu" aria-expanded="false" aria-controls="navDropdown">
                <span class="nav-toggle-icon">${ICON_MENU}</span>
                <span class="nav-toggle-label">Menu</span>
            </button>`;
}

function header({ subtitle, subtitleId }) {
  const sub = subtitle
    ? `\n                    <p class="header-subtitle"${subtitleId ? ` id="${subtitleId}"` : ''}>${subtitle}</p>`
    : '';
  return `<header class="site-header">
        <div class="header-content">
            <div class="header-brand-block">
                <div>
                    <div class="header-brand-eyebrow">Roasters · Cafes · Community</div>
                    <a href="/index.html" class="header-logo"><em>San Diego</em> <strong>Specialty Coffee</strong></a>${sub}
                </div>
            </div>
            ${menuButton()}
        </div>
    </header>`;
}

function drawer(activeKey) {
  const links = NAV_LINKS.map(([href, label, keys]) => {
    const active = keys.includes(activeKey);
    return `        <a href="${href}"${active ? ' class="active" aria-current="page"' : ''}>${label}</a>`;
  }).join('\n');
  return `<nav class="nav-dropdown" id="navDropdown" aria-label="Site navigation">
        <div class="nav-drawer-header">
            <span class="nav-drawer-brand"><img src="/images/brand/bag-96.webp" alt="" width="28" height="34"><span><em>San Diego</em><br><strong>Specialty Coffee</strong></span></span>
            <button class="nav-drawer-close" id="navDrawerClose" aria-label="Close navigation">${ICON_CLOSE}</button>
        </div>
${links}
        <div class="nav-social">
            <span class="nav-social-label">Follow Us</span>
            <div class="nav-social-icons">
                <a href="https://reddit.com/r/SanDiegoCoffeeBeans" target="_blank" rel="noopener" aria-label="r/SanDiegoCoffeeBeans on Reddit" class="nav-social-icon reddit">${SVG_REDDIT}</a>
                <a href="https://www.instagram.com/sdcoffeebeans/" target="_blank" rel="noopener" aria-label="@sdcoffeebeans on Instagram" class="nav-social-icon instagram">${SVG_INSTAGRAM}</a>
            </div>
        </div>
    </nav>`;
}

function locationCount() {
  try {
    const m = fs.readFileSync(path.join(ROOT, 'location-count.js'), 'utf8').match(/LOCATION_COUNT\s*=\s*(\d+)/);
    if (m) return m[1];
  } catch (e) { /* fall through */ }
  return '200+';
}

function footer() {
  const year = new Date().getFullYear();
  return `<footer class="site-footer">
        <div class="footer-inner">
            <div class="footer-brand">
                <img src="/images/brand/bag-160.webp" alt="" width="69" height="84" loading="lazy">
                <div>
                    <p class="footer-wordmark"><em>San Diego</em> <strong>Specialty Coffee</strong></p>
                    <p class="footer-tagline">An independent, community-built guide to San Diego's specialty cafes and roasters, from <a href="https://reddit.com/r/SanDiegoCoffeeBeans" target="_blank" rel="noopener">r/SanDiegoCoffeeBeans</a>.</p>
                </div>
            </div>
            <nav aria-label="Footer">
                <p class="footer-heading">Explore</p>
                <ul class="footer-links">
                    <li><a href="/map.html">Map</a></li>
                    <li><a href="/guides.html">Guides</a></li>
                    <li><a href="/roaster-highlights.html">Roaster Stories</a></li>
                    <li><a href="/blog.html">Blog</a></li>
                    <li><a href="/news.html">News &amp; Events</a></li>
                    <li><a href="/submit.html">Add a Spot</a></li>
                    <li><a href="/about.html">About</a></li>
                </ul>
            </nav>
            <div>
                <p class="footer-heading">Newsletter</p>
                <form class="nl-form" novalidate>
                    <label for="nlEmail" class="nl-label">Occasional San Diego coffee news, openings and events.</label>
                    <div class="nl-input-wrap">
                        <input type="email" id="nlEmail" name="email" placeholder="you@email.com" autocomplete="email" required aria-label="Email address">
                        <input type="text" name="website_hp" tabindex="-1" autocomplete="off" aria-hidden="true" class="nl-hp">
                        <button type="submit">Subscribe</button>
                    </div>
                    <span class="nl-msg" role="status" aria-live="polite"></span>
                </form>
            </div>
        </div>
        <div class="footer-bottom">
            <div class="footer-meta">
                <span>© ${year} sandiegocoffee.co</span>
                <span class="footer-sep">·</span>
                <span><span id="footerCount">${locationCount()}</span> locations and counting</span>
                <span class="footer-sep">·</span>
                <a href="/privacy.html">Privacy</a>
            </div>
            <div class="footer-social">
                <a href="https://reddit.com/r/SanDiegoCoffeeBeans" target="_blank" rel="noopener" aria-label="r/SanDiegoCoffeeBeans on Reddit">${SVG_REDDIT}</a>
                <a href="https://www.instagram.com/sdcoffeebeans/" target="_blank" rel="noopener" aria-label="@sdcoffeebeans on Instagram">${SVG_INSTAGRAM}</a>
            </div>
        </div>
        <script>
        document.addEventListener('DOMContentLoaded', function () {
          var form = document.querySelector('.nl-form');
          if (!form) return;
          form.addEventListener('submit', async function (e) {
            e.preventDefault();
            var btn = form.querySelector('button[type=submit]');
            var msg = form.querySelector('.nl-msg');
            var email = form.querySelector('input[name=email]').value.trim();
            if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
              msg.textContent = 'Please enter a valid email.'; msg.className = 'nl-msg err'; return;
            }
            btn.disabled = true; btn.textContent = '…'; msg.textContent = '';
            try {
              var res = await fetch('/.netlify/functions/submit-to-sheets', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ submissionType: 'newsletter', email: email, website_hp: form.querySelector('input[name=website_hp]').value, source: window.location.pathname })
              });
              if (!res.ok) throw new Error('bad response');
              msg.textContent = "Thanks, you're on the list!"; msg.className = 'nl-msg ok';
              form.reset();
            } catch (err) {
              msg.textContent = 'Something went wrong. Try again.'; msg.className = 'nl-msg err';
            } finally {
              btn.disabled = false; btn.textContent = 'Subscribe';
            }
          });
        });
        </script>
    </footer>`;
}

// ── Transforms ──────────────────────────────────────────────────────────────

function ensureCss(html) {
  if (html.includes('/css/base.css')) return html;
  const i = html.search(/<style[\s>]/);
  const headEnd = html.indexOf('</head>');
  const at = i !== -1 && i < headEnd ? i : headEnd;
  return html.slice(0, at) + CSS_LINKS + html.slice(at);
}

function syncHeader(html, file) {
  if (BESPOKE_HEADER.has(file)) {
    // keep the bespoke header, just modernise the menu button
    return html.replace(/<button class="nav-toggle"[\s\S]*?<\/button>/, menuButton());
  }
  const m = html.match(/<header(?:\s[^>]*)?>[\s\S]*?<\/header>/);
  if (!m) return html;
  const sub = m[0].match(/<p class="header-subtitle"(?:\s+id="([^"]+)")?>([\s\S]*?)<\/p>/);
  return html.replace(m[0], header({ subtitle: sub ? sub[2].trim() : '', subtitleId: sub && sub[1] }));
}

function syncDrawer(html, activeKey) {
  return html.replace(/<nav class="nav-dropdown"[\s\S]*?<\/nav>/, drawer(activeKey));
}

function syncFooter(html, file) {
  if (NO_FOOTER.has(file)) return html;
  // Drop the legacy per-page newsletter <style> that sat right before <footer>
  html = html.replace(/<style>\s*\.footer-subscribe[\s\S]*?<\/style>\s*(?=<footer)/, '');
  return html.replace(/<footer(?:\s[^>]*)?>[\s\S]*?<\/footer>/, footer());
}

function syncPage(abs, activeKey) {
  const file = path.basename(abs);
  const before = fs.readFileSync(abs, 'utf8');
  let html = before;
  html = ensureCss(html);
  html = syncHeader(html, abs.includes(`${path.sep}neighborhoods${path.sep}`) ? 'neighborhood' : file);
  html = syncDrawer(html, activeKey);
  html = syncFooter(html, file);
  return { before, after: html };
}

function targets() {
  const list = PAGES.map(f => [path.join(ROOT, f), f]);
  const nb = path.join(ROOT, 'neighborhoods');
  if (fs.existsSync(nb)) {
    for (const d of fs.readdirSync(nb)) {
      const p = path.join(nb, d, 'index.html');
      if (fs.existsSync(p)) list.push([p, 'neighborhood']);
    }
  }
  return list.filter(([p]) => fs.existsSync(p));
}

function run({ check = false, quiet = false } = {}) {
  let changed = 0;
  for (const [abs, key] of targets()) {
    const { before, after } = syncPage(abs, key);
    if (before !== after) {
      changed++;
      if (check) console.log('out of sync:', path.relative(ROOT, abs));
      else fs.writeFileSync(abs, after, 'utf8');
    }
  }
  if (!quiet) console.log(check ? `${changed} page(s) out of sync` : `sync-chrome: updated ${changed} page(s)`);
  return changed;
}

module.exports = { run };

if (require.main === module) {
  const check = process.argv.includes('--check');
  const n = run({ check });
  if (check && n) process.exit(1);
}
