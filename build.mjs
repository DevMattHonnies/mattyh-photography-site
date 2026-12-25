// Static site generator for Matty H Photography.
// Usage: node build.mjs            -> dist/ (production, root-relative links, all image sizes)
//        node build.mjs --preview  -> dist-preview/ (clickable preview, relative links, fewer images)
import fs from 'node:fs';
import path from 'node:path';

const PREVIEW = process.argv.includes('--preview');
const ROOT = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(ROOT, PREVIEW ? 'dist-preview' : 'dist');
const SITE = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/site.json'), 'utf8'));
const B = SITE.business;
const YEAR = new Date().getFullYear();
const PREVIEW_PER_GALLERY = 12;          // images kept per gallery in preview mode
const SIZES = PREVIEW ? [1000] : [500, 1000, 1500];

// ---------- helpers ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slugify = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function jpegSize(file) {
  const buf = fs.readFileSync(file);
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return { w: 3, h: 2 };
}
const dimCache = new Map();
function dims(id) {
  if (!dimCache.has(id)) dimCache.set(id, jpegSize(path.join(ROOT, 'images', `${id}-1000.jpg`)));
  return dimCache.get(id);
}
const usedImages = new Set();

// Each page is rendered with a `rel` function that turns a site path like "/about/" into the right href.
function makeRel(pagePath) {
  const depth = pagePath.split('/').filter(Boolean).length;
  return p => {
    if (!PREVIEW) return p;
    const up = '../'.repeat(depth) || './';
    let t = p.replace(/^\//, '');
    if (t === '' || t.endsWith('/')) t += 'index.html';
    return up + t;
  };
}

function img(rel, id, { alt = '', cls = '', sizes = '100vw', eager = false, maxw = 1500 } = {}) {
  usedImages.add(id);
  const { w, h } = dims(id);
  let avail = SIZES.filter(s => s <= Math.max(maxw, 500)); if (!avail.length) avail = [SIZES[0]];
  const srcset = avail.map(s => `${rel(`/images/${id}-${s}.jpg`)} ${s}w`).join(', ');
  const src = rel(`/images/${id}-${avail[avail.length - 1]}.jpg`);
  return `<img src="${src}" srcset="${srcset}" sizes="${sizes}" width="${w}" height="${h}" alt="${esc(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"'}${cls ? ` class="${cls}"` : ''}>`;
}

// ---------- tiny markdown ----------
function inline(s) {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2">$1</a>');
}
function markdown(md, rel) {
  const lines = md.split('\n');
  let out = '', para = [], list = [];
  const flush = () => {
    if (para.length) { out += `<p>${inline(para.join(' '))}</p>\n`; para = []; }
    if (list.length) { out += `<ul>${list.map(l => `<li>${inline(l)}</li>`).join('')}</ul>\n`; list = []; }
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    let m;
    if (!line.trim()) { flush(); continue; }
    if ((m = line.match(/^\{\{gallery:\s*(.+)\}\}$/))) {
      flush();
      const ids = m[1].split(',').map(s => s.trim()).filter(Boolean);
      out += `<div class="post-gallery">${galleryGrid(rel, ids, { row: 240 })}</div>\n`;
      continue;
    }
    if ((m = line.match(/^(#{1,4})\s+(.*)/))) { flush(); const l = m[1].length + 1; out += `<h${l}>${inline(m[2])}</h${l}>\n`; continue; }
    if (/^---+$/.test(line)) { flush(); out += '<hr>\n'; continue; }
    if ((m = line.match(/^[-*]\s+(.*)/))) { if (para.length) flush(); list.push(m[1]); continue; }
    if (list.length) flush();
    para.push(line.trim());
  }
  flush();
  return out;
}
function frontmatter(txt) {
  const m = txt.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const meta = {};
  for (const l of m[1].split('\n')) { const i = l.indexOf(':'); meta[l.slice(0, i).trim()] = l.slice(i + 1).trim(); }
  return { meta, body: m[2] };
}
const POSTS = fs.readdirSync(path.join(ROOT, 'content/blog')).filter(f => f.endsWith('.md')).map(f => {
  const { meta, body } = frontmatter(fs.readFileSync(path.join(ROOT, 'content/blog', f), 'utf8'));
  return { ...meta, body, tags: (meta.tags || '').split(',').map(s => s.trim()).filter(Boolean) };
}).sort((a, b) => b.date.localeCompare(a.date));
const fmtDate = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

// ---------- layout ----------
function nav(rel, current) {
  const item = n => {
    const active = current === n.href || (n.children || []).some(c => c.href === current) ? ' is-active' : '';
    if (!n.children) return `<li class="nav__item${active}"><a href="${rel(n.href)}">${esc(n.label)}</a></li>`;
    return `<li class="nav__item has-children${active}"><a href="${rel(n.href)}">${esc(n.label)}</a><button class="nav__toggle" aria-label="Open ${esc(n.label)} menu" aria-expanded="false"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 3l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.2"/></svg></button><ul class="nav__sub">${n.children.map(c => `<li><a href="${rel(c.href)}">${esc(c.label)}</a></li>`).join('')}</ul></li>`;
  };
  return `<ul class="nav__list">${SITE.nav.map(item).join('')}<li class="nav__item nav__item--cta"><a class="btn btn--solid btn--sm" href="${rel('/book/')}">Book a session</a></li></ul>`;
}

function layout({ rel, pagePath, title, meta, body, bodyClass = '', ogImage, jsonld, head = '' }) {
  const fullTitle = title ? `${title} - ${B.name}` : B.name;
  const canonical = B.url + pagePath;
  const og = ogImage ? `${B.url}/images/${ogImage}-1500.jpg` : '';
  const search = `<meta name="claude:search" content="${esc(`Portfolio and booking website for a Southern Oregon photographer. Visitors browse family, senior, elopement and concert photo galleries, read pricing and blog posts, and book a session on a calendar. Clean white layout with large photographs.`)}">`;
  return `<!DOCTYPE html>
<html lang="en"${PREVIEW ? ' data-preview="true"' : ''}>
<head>
<meta charset="utf-8">
<title>${esc(fullTitle)}</title>
${search}
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="${esc(meta || B.tagline)}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(B.name)}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(meta || B.tagline)}">
${og ? `<meta property="og:image" content="${og}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${rel('/favicon.svg')}" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Jost:wght@300;400;500&family=Lato:wght@300;400;700&family=Source+Serif+4:ital,opsz,wght@1,8..60,400&display=swap">
<link rel="stylesheet" href="${rel('/css/site.css')}">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>` : ''}
${head}
</head>
<body class="${bodyClass}">
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <a class="brand" href="${rel('/')}" aria-label="${esc(B.name)} home"><span>Matty H</span><span>Photography</span></a>
  <button class="nav-burger" aria-label="Open menu" aria-expanded="false" aria-controls="nav"><span></span><span></span><span></span></button>
  <nav class="nav" id="nav" aria-label="Main">${nav(rel, pagePath)}</nav>
</header>
<main id="main">
${body}
</main>
<footer class="site-footer">
  <div class="site-footer__inner">
    <div class="site-footer__col">
      <a class="brand brand--footer" href="${rel('/')}"><span>Matty H</span><span>Photography</span></a>
      <p class="muted">${esc(B.tagline)}.<br>${esc(B.serviceArea)}</p>
    </div>
    <div class="site-footer__col">
      <p class="eyebrow">Explore</p>
      <ul class="footer-links">${SITE.nav.map(n => `<li><a href="${rel(n.href)}">${esc(n.label)}</a></li>`).join('')}<li><a href="${rel('/book/')}">Book a session</a></li></ul>
    </div>
    <div class="site-footer__col">
      <p class="eyebrow">Say hello</p>
      <ul class="footer-links">
        <li><a href="${esc(B.instagram)}" rel="noopener" target="_blank">Instagram</a></li>
        <li><a href="${rel('/contact/')}">Contact</a></li>
        <li><a href="${rel('/gift-certificates/')}">Gift certificates</a></li>
        <li><a href="${rel('/client-galleries/')}">Client galleries</a></li>
        ${B.email ? `<li><a href="mailto:${esc(B.email)}">${esc(B.email)}</a></li>` : ''}
      </ul>
    </div>
  </div>
  <p class="site-footer__copy">© ${YEAR} ${esc(B.name)}. All photographs are copyrighted and may not be used without permission.</p>
</footer>
<div class="lightbox" id="lightbox" hidden aria-modal="true" role="dialog" aria-label="Image viewer">
  <button class="lightbox__close" aria-label="Close">×</button>
  <button class="lightbox__prev" aria-label="Previous">‹</button>
  <figure class="lightbox__fig"><img alt="" id="lightbox-img"><figcaption id="lightbox-cap"></figcaption></figure>
  <button class="lightbox__next" aria-label="Next">›</button>
</div>
<script src="${rel('/js/site.js')}" defer></script>
</body>
</html>`;
}

const cta = (rel, { kicker, title, image, href = '/book/', label = 'Book a session' } = {}) => `
<section class="cta-band">
  ${img(rel, image, { sizes: '100vw', cls: 'cta-band__img', alt: '' })}
  <div class="cta-band__inner">
    <p class="eyebrow eyebrow--light">${esc(kicker || 'Moments framed in time')}</p>
    <h2 class="display">${esc(title || "Let's document your story")}</h2>
    <a class="btn btn--light" href="${rel(href)}">${esc(label)}</a>
  </div>
</section>`;

// Justified rows: each item grows by its aspect ratio so rows fill the width and photos keep their shape.
const galleryGrid = (rel, ids, { sizes = '(min-width: 1100px) 33vw, (min-width: 640px) 50vw, 100vw', row = 300 } = {}) =>
  `<div class="justified" style="--row:${row}px">${ids.map((id, i) => { const { w, h } = dims(id); const r = (w / h).toFixed(3); return `<a class="justified__item" style="--r:${r}" href="${rel(`/images/${id}-${SIZES[SIZES.length - 1]}.jpg`)}" data-lightbox data-index="${i}">${img(rel, id, { sizes, maxw: 1000, alt: '' })}</a>`; }).join('')}<span class="justified__fill"></span></div>`;
const capped = ids => ids.slice(0, PREVIEW ? PREVIEW_PER_GALLERY : (SITE.galleryMax || ids.length));

// ---------- pages ----------
const pages = [];
const add = (pagePath, fn) => pages.push({ pagePath, fn });

// Home
add('/', rel => {
  const H = SITE.home;
  const cats = ['portraits', 'weddings', 'seniors', 'concerts'];
  return layout({
    rel, pagePath: '/', title: '', meta: H.meta, bodyClass: 'home', ogImage: H.hero.images[0],
    jsonld: { '@context': 'https://schema.org', '@type': 'ProfessionalService', name: B.name, description: B.tagline, url: B.url, image: `${B.url}/images/${H.hero.images[0]}-1500.jpg`, address: { '@type': 'PostalAddress', addressLocality: 'Jacksonville', addressRegion: 'OR', addressCountry: 'US' }, areaServed: ['Medford', 'Ashland', 'Jacksonville', 'Rogue Valley', 'Southern Oregon', 'Portland'], sameAs: [B.instagram], priceRange: '$$', founder: B.owner },
    body: `
<section class="hero hero--rotating" aria-roledescription="carousel" aria-label="Recent work">
  ${H.hero.images.map((id, i) => `<div class="hero__slide${i === 0 ? ' is-active' : ''}">${img(rel, id, { sizes: '100vw', eager: i === 0, alt: (H.hero.alts || [])[i] || '' })}</div>`).join('')}
  <div class="hero__dots" role="tablist">${H.hero.images.map((id, i) => `<button role="tab" aria-selected="${i === 0}" aria-label="Photo ${i + 1}" data-goto="${i}"></button>`).join('')}</div>
  <div class="hero__text">
    <p class="eyebrow eyebrow--light">${esc(H.hero.kicker)}</p>
    <h1 class="display">${esc(H.hero.title)}</h1>
    <p class="hero__sub">${esc(H.hero.text)}</p>
    <p class="hero__actions"><a class="btn btn--solid-light" href="${rel(H.hero.primary.href)}">${esc(H.hero.primary.label)}</a> <a class="btn btn--light" href="${H.hero.secondary.href.startsWith('#') ? H.hero.secondary.href : rel(H.hero.secondary.href)}">${esc(H.hero.secondary.label)}</a></p>
  </div>
</section>

<section class="section services" id="work">
  <p class="eyebrow center">What I shoot</p>
  <h2 class="section-title center">Real moments, real people</h2>
  <div class="services__grid">
    ${cats.map(c => { const cat = SITE.categories[c]; const first = SITE.galleries[SITE.order[c][0]]; return `<a class="service" href="${rel(`/${cat.slug}/`)}">
      ${img(rel, first.cover, { sizes: '(min-width: 900px) 25vw, 50vw', maxw: 1000, alt: cat.title })}
      <span class="service__label">${esc(cat.title)}</span></a>`; }).join('')}
  </div>
</section>

<section class="section intro">
  <div class="intro__img">${img(rel, H.intro.image, { sizes: '(min-width: 900px) 40vw, 100vw', maxw: 1000, alt: 'Matt Honnies' })}</div>
  <div class="intro__text">
    <p class="eyebrow">About</p>
    <h2 class="section-title">${esc(H.intro.title)}</h2>
    <p class="lede">${esc(H.intro.text)}</p>
    <a class="btn" href="${rel('/about/')}">More about me</a>
  </div>
</section>

<section class="section section--flush">
  <div class="strip">${H.mosaic.slice(0, PREVIEW ? 10 : 20).map((id, i) => `<a class="strip__item" href="${rel(`/images/${id}-${SIZES[SIZES.length - 1]}.jpg`)}" data-lightbox data-index="${i}">${img(rel, id, { sizes: '(min-width: 900px) 20vw, 45vw', maxw: 1000 })}</a>`).join('')}</div>
</section>

<section class="section quote">
  <blockquote class="quote__text">“${esc(SITE.testimonials.items[0].text.split('. ').slice(0, 2).join('. '))}.”</blockquote>
  <p class="quote__cite">${esc(SITE.testimonials.items[0].name)}, ${esc(SITE.testimonials.items[0].role)} · <a href="${rel('/testimonials/')}">More testimonials</a></p>
</section>

<section class="section how">
  <p class="eyebrow center">How it works</p>
  <h2 class="section-title center">Booking is the easy part</h2>
  <ol class="steps steps--compact">
    ${SITE.experience.steps.map((s, i) => `<li class="step"><span class="step__num">0${i + 1}.</span><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></li>`).join('')}
  </ol>
  <p class="center"><a class="btn btn--solid" href="${rel('/book/')}">Book a session</a> <a class="btn" href="${rel('/investment/')}">See packages & pricing</a></p>
</section>

${cta(rel, H.cta)}`
  });
});

// Category index pages
for (const [key, cat] of Object.entries(SITE.categories)) {
  if (key === 'concerts') continue;
  add(`/${cat.slug}/`, rel => layout({
    rel, pagePath: `/${cat.slug}/`, title: cat.seo, meta: cat.meta, ogImage: SITE.galleries[SITE.order[key][0]].cover,
    body: `
<section class="page-head">
  <p class="eyebrow">${esc(B.short)} · Galleries</p>
  <h1 class="display display--dark">${esc(cat.title)}</h1>
  <p class="lede center">${esc(cat.intro)}</p>
</section>
<section class="section">
  <div class="cards">
    ${SITE.order[key].map(slug => { const g = SITE.galleries[slug]; return `<a class="card" href="${rel(`/${slug}/`)}">
      <div class="card__img">${img(rel, g.cover, { sizes: '(min-width: 900px) 33vw, (min-width: 600px) 50vw, 100vw', maxw: 1000, alt: g.title })}</div>
      <h2 class="card__title">${esc(g.title)}</h2>
      <p class="card__sub">${esc(g.subtitle)}</p>
      <span class="card__link">View gallery</span></a>`; }).join('')}
  </div>
</section>
<section class="section trio">
  <a class="trio__item" href="${rel('/about/')}"><p class="eyebrow">Find out more</p><h3>About me</h3></a>
  <a class="trio__item" href="${esc(B.instagram)}" target="_blank" rel="noopener"><p class="eyebrow">Follow me on</p><h3>Instagram</h3></a>
  <a class="trio__item" href="${rel('/book/')}"><p class="eyebrow">Get in touch</p><h3>Book a session</h3></a>
</section>
${cta(rel, { image: SITE.home.cta.image })}`
  }));
}

// Concerts landing page: a different audience (bands, venues, festivals, publicists)
add('/concerts/', rel => { const C = SITE.concerts; const cat = SITE.categories.concerts; const heroImg = SITE.galleries['the-wonder-years'].images[0]; return layout({
  rel, pagePath: '/concerts/', title: cat.seo, meta: cat.meta, ogImage: heroImg, bodyClass: 'theme-dark',
  body: `
<section class="hero hero--short">
  ${img(rel, heroImg, { sizes: '100vw', eager: true, alt: 'The Wonder Years performing at Revolution Hall, Portland' })}
  <div class="hero__text">
    <p class="eyebrow eyebrow--light">Concerts & live music</p>
    <h1 class="display">Oregon concert photographer</h1>
    <p class="hero__sub">${esc(C.pitch)}</p>
    <p class="hero__actions"><a class="btn btn--solid-light" href="#inquire">Request a photo pass</a> <a class="btn btn--light" href="#shows">See the shows</a></p>
  </div>
</section>
<section class="section concerts-offer">
  <div class="offer">${C.offer.map(o => `<div class="offer__item"><h2>${esc(o.title)}</h2><p>${esc(o.text)}</p></div>`).join('')}</div>
  <div class="concerts-facts">
    <div><p class="eyebrow">Venues & festivals</p><ul class="plain">${C.venues.map(v => `<li>${esc(v)}</li>`).join('')}</ul></div>
    <div><p class="eyebrow">Artists & clients</p><ul class="plain plain--2">${C.clients.map(v => `<li>${esc(v)}</li>`).join('')}</ul></div>
  </div>
</section>
<section class="section quote quote--band">
  <blockquote class="quote__text">“${esc(C.quote.text)}”</blockquote>
  <p class="quote__cite">${esc(C.quote.name)}, ${esc(C.quote.role)}</p>
</section>
${(C.upcoming || []).length ? `<section class="section section--narrow upcoming">
  <p class="eyebrow center">Shooting next</p>
  <h2 class="section-title center">Where I'll be</h2>
  <ul class="upcoming__list">${C.upcoming.map(u => `<li><span class="upcoming__date">${fmtDate(u.date)}</span><span class="upcoming__artist">${esc(u.artist)}</span><span class="upcoming__venue">${esc(u.venue)}</span></li>`).join('')}</ul>
  <p class="center muted">Playing one of these? Say hi at the barrier, or <a href="#inquire">request a pass</a> for your own show.</p>
</section>` : ''}
<section class="section" id="shows">
  <p class="eyebrow center">Recent shows</p>
  <h2 class="section-title center">Galleries</h2>
  <div class="cards cards--shows">
    ${SITE.order.concerts.map(slug => { const g = SITE.galleries[slug]; return `<a class="card" href="${rel(`/${slug}/`)}">
      <div class="card__img card__img--wide">${img(rel, g.cover, { sizes: '(min-width: 900px) 33vw, (min-width: 600px) 50vw, 100vw', maxw: 1000, alt: g.title })}</div>
      <h3 class="card__title">${esc(g.title)}</h3>
      <p class="card__sub">${esc(g.subtitle)}</p></a>`; }).join('')}
  </div>
</section>
<section class="section section--narrow" id="inquire">
  <p class="eyebrow center">Shooting your show?</p>
  <h2 class="section-title center">Request a photo pass</h2>
  <p class="lede center">Bands, venues, festivals and publicists: tell me about the show and what you need. I'll reply within one business day with availability and a quote.</p>
  <form class="form" id="concert-form" name="concert" method="POST" data-netlify="true" netlify-honeypot="bot-field" action="/thanks/">
    <input type="hidden" name="form-name" value="concert">
    <p class="hp"><label>Don't fill this out: <input name="bot-field"></label></p>
    <div class="form__grid">
      <div class="form__row"><label for="k-name">Your name</label><input id="k-name" name="name" required autocomplete="name"></div>
      <div class="form__row"><label for="k-email">Email</label><input id="k-email" name="email" type="email" required autocomplete="email"></div>
      <div class="form__row"><label for="k-org">Band, venue or organization</label><input id="k-org" name="organization" required></div>
      <div class="form__row"><label for="k-role">You are</label><select id="k-role" name="role"><option>In the band</option><option>Venue or promoter</option><option>Festival</option><option>Management or publicist</option><option>Other</option></select></div>
      <div class="form__row"><label for="k-date">Show date</label><input id="k-date" name="show_date" type="date"></div>
      <div class="form__row"><label for="k-venue">Venue & city</label><input id="k-venue" name="venue" placeholder="e.g. Revolution Hall, Portland"></div>
      <div class="form__row"><label for="k-need">What do you need?</label><select id="k-need" name="need"><option>Live set coverage</option><option>Promo or portraits</option><option>Both</option><option>Multi-night or festival coverage</option></select></div>
      <div class="form__row"><label for="k-links">Links (optional)</label><input id="k-links" name="links" placeholder="Instagram, Bandcamp, event page"></div>
    </div>
    <div class="form__row"><label for="k-msg">Anything else?</label><textarea id="k-msg" name="message" rows="4" placeholder="Set times, photo pit situation, turnaround you need, budget range…"></textarea></div>
    <button class="btn btn--solid" type="submit">Send request</button>
    <p class="form__status" role="status" aria-live="polite"></p>
  </form>
</section>`
}); });

// Gallery pages
for (const g of Object.values(SITE.galleries)) {
  const ids = capped(g.images);
  const cat = SITE.categories[g.cat];
  add(`/${g.slug}/`, rel => layout({
    rel, pagePath: `/${g.slug}/`, title: g.seo, meta: g.meta, ogImage: g.cover, bodyClass: g.cat === 'concerts' ? 'theme-dark' : '',
    body: `
<section class="page-head">
  <p class="eyebrow"><a href="${rel(`/${cat.slug}/`)}">${esc(cat.title)}</a></p>
  <h1 class="display display--dark">${esc(g.title)}</h1>
  <p class="lede center">${esc(g.subtitle)}</p>
</section>
<section class="section section--wide">
  ${galleryGrid(rel, ids)}
  ${PREVIEW && g.images.length > ids.length ? `<p class="center muted">Preview shows ${ids.length} of ${g.images.length} photos in this gallery.</p>` : ''}
</section>
${g.cat === 'concerts' ? `<section class="section center">
  <p class="eyebrow">Shooting your show?</p>
  <h2 class="section-title">Let's talk about a photo pass</h2>
  <a class="btn btn--solid" href="${rel('/concerts/')}#inquire">Request a photo pass</a>
</section>` : `<section class="section center">
  <p class="eyebrow">Like what you see?</p>
  <h2 class="section-title">Let's make yours</h2>
  <a class="btn btn--solid" href="${rel('/book/')}">Book a session</a>
</section>`}
${cta(rel, { image: SITE.home.cta.image })}`
  }));
}

// Investment
add('/investment/', rel => layout({
  rel, pagePath: '/investment/', title: 'Investment', meta: SITE.investment.meta, ogImage: SITE.packages[0].image,
  body: `
<section class="page-head">
  <p class="eyebrow">Packages & pricing</p>
  <h1 class="display display--dark">Investment</h1>
  <p class="lede center">Simple packages, no surprises. Every session includes an online gallery of edited, high-resolution photos. Portrait sessions are held with a deposit of half the cost; elopements and custom sessions are planned together first.</p>
  <p class="center"><a class="btn btn--solid" href="${rel('/book/')}">Book a session</a></p>
</section>
<section class="section">
  ${SITE.packages.map((p, i) => `<article class="package${i % 2 ? ' package--flip' : ''}" id="${p.id}">
    <div class="package__img">${img(rel, p.image, { sizes: '(min-width: 900px) 45vw, 100vw', maxw: 1000, alt: p.name })}</div>
    <div class="package__text">
      <h2 class="section-title">${esc(p.name)}</h2>
      <p class="package__price">${esc(p.priceLabel)}</p>
      <ul class="package__points">${p.points.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      <p class="package__deposit">${p.consult ? 'No deposit until we agree on the plan' : `Deposit to hold the date: $${p.deposit} (half the session cost)`}</p>
      <a class="btn" href="${rel('/book/')}#${p.id}">${p.consult ? 'Request a consultation' : `Book a ${esc(p.name.toLowerCase())} session`}</a>
      ${p.id === 'senior' ? `<p class="muted" style="margin-top:.8rem"><a href="${rel('/senior-questionnaire/')}">See the "Get to know me" questionnaire</a></p>` : ''}
    </div>
  </article>`).join('')}
</section>
<section class="section section--narrow">
  <h2 class="section-title center">Good to know</h2>
  <dl class="faq">${SITE.investment.notes.map(n => `<div class="faq__item"><dt>${esc(n.title)}</dt><dd>${esc(n.text)}</dd></div>`).join('')}</dl>
</section>
${cta(rel, { image: SITE.investment.ctaImage || SITE.home.cta.image })}`
}));

// About
add('/about/', rel => { const A = SITE.about; return layout({
  rel, pagePath: '/about/', title: 'About', meta: A.meta, ogImage: A.portrait,
  body: `
<section class="section about-hero">
  <div class="about-hero__img">${img(rel, A.portrait, { sizes: '(min-width: 900px) 40vw, 100vw', maxw: 1000, alt: 'Matt Honnies, photographer', eager: true })}</div>
  <div class="about-hero__text">
    <p class="eyebrow">About</p>
    <h1 class="section-title">${esc(A.title)}</h1>
    <p class="pull">${esc(A.pull)}</p>
    ${A.paragraphs.map(p => `<p>${esc(p)}</p>`).join('')}
    <a class="btn" href="${rel('/portraits/')}">View portfolio</a>
  </div>
</section>
<section class="section section--flush"><div class="strip strip--6">${A.strip.map((id, i) => `<a class="strip__item" href="${rel(`/images/${id}-${SIZES[SIZES.length - 1]}.jpg`)}" data-lightbox data-index="${i}">${img(rel, id, { sizes: '(min-width: 900px) 16vw, 33vw', maxw: 500 })}</a>`).join('')}</div></section>
<section class="section">
  <ol class="steps">${A.facts.map((f, i) => `<li class="step"><span class="step__num">0${i + 1}.</span><h3>${esc(f.title)}</h3><p>${esc(f.text)}</p></li>`).join('')}</ol>
</section>
${cta(rel, { image: SITE.home.cta.image })}`
}); });

// Experience
add('/experience/', rel => { const E = SITE.experience; return layout({
  rel, pagePath: '/experience/', title: 'Experience', meta: E.meta, ogImage: E.image,
  body: `
<section class="page-head">
  <p class="eyebrow">The experience</p>
  <h1 class="display display--dark">My approach</h1>
  <p class="lede center">From booking to gallery delivery, here's how a session with me works.</p>
</section>
<section class="section"><ol class="steps">${E.steps.map((s, i) => `<li class="step"><span class="step__num">0${i + 1}.</span><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></li>`).join('')}</ol></section>
<section class="section section--narrow">
  <h2 class="section-title center">FAQ</h2>
  <dl class="faq">${E.faq.map(f => `<div class="faq__item"><dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd></div>`).join('')}</dl>
  <p class="center"><a class="btn btn--solid" href="${rel('/book/')}">Book a session</a></p>
</section>
${cta(rel, { image: E.image })}`
}); });

// Testimonials
add('/testimonials/', rel => { const T = SITE.testimonials; return layout({
  rel, pagePath: '/testimonials/', title: 'Testimonials', meta: T.meta, ogImage: T.items[0].image,
  body: `
<section class="page-head"><p class="eyebrow">Kind words</p><h1 class="display display--dark">What people say</h1></section>
<section class="section">${T.items.map((t, i) => `<article class="package${i % 2 ? ' package--flip' : ''}">
  <div class="package__img">${img(rel, t.image, { sizes: '(min-width: 900px) 45vw, 100vw', maxw: 1000, alt: '' })}</div>
  <div class="package__text"><blockquote class="testimonial">“${esc(t.text)}”</blockquote><p class="quote__cite">${esc(t.name)} · ${esc(t.role)}</p></div>
</article>`).join('')}</section>
${B.googleReviewUrl ? `<section class="section center"><p class="eyebrow">Worked with me?</p><h2 class="section-title">Leave a review</h2><p class="lede">A few honest words on Google help the next family or band find me.</p><a class="btn" href="${esc(B.googleReviewUrl)}" target="_blank" rel="noopener">Review on Google</a></section>` : ''}
${cta(rel, { image: SITE.home.cta.image })}`
}); });

// Gift certificates
add('/gift-certificates/', rel => { const Gf = SITE.gift; return layout({
  rel, pagePath: '/gift-certificates/', title: 'Gift certificates', meta: Gf.meta, ogImage: Gf.image,
  body: `
<section class="section split">
  <div class="split__img">${img(rel, Gf.image, { sizes: '(min-width: 900px) 45vw, 100vw', maxw: 1000, alt: '', eager: true })}</div>
  <div class="split__text">
    <p class="eyebrow">Gift certificates</p>
    <h1 class="section-title">Give a session</h1>
    <p>${esc(Gf.intro)}</p>
    <div class="gift-options">${Gf.options.map(o => `<div class="gift-option"><span class="gift-option__label">${esc(o.label)}</span><span class="gift-option__amount">${o.amount ? `$${o.amount}` : 'You choose'}</span><span class="muted">${esc(o.note)}</span></div>`).join('')}</div>
    ${B.giftPaymentLink ? `<p><a class="btn btn--solid" href="${esc(B.giftPaymentLink)}" target="_blank" rel="noopener">Buy a gift certificate</a></p><p class="muted">Pay securely online. The certificate arrives by email within one business day.</p>` : ''}
    <h2 class="section-title" style="font-size:1.5rem;margin-top:2rem">${B.giftPaymentLink ? 'Prefer to arrange it directly?' : 'Request a gift certificate'}</h2>
    <form class="form" id="gift-form" name="gift" method="POST" data-netlify="true" netlify-honeypot="bot-field" action="/thanks/">
      <input type="hidden" name="form-name" value="gift">
      <p class="hp"><label>Don't fill this out: <input name="bot-field"></label></p>
      <div class="form__grid">
        <div class="form__row"><label for="g-name">Your name</label><input id="g-name" name="name" required autocomplete="name"></div>
        <div class="form__row"><label for="g-email">Your email</label><input id="g-email" name="email" type="email" required autocomplete="email"></div>
        <div class="form__row"><label for="g-to">Who is it for?</label><input id="g-to" name="recipient" required></div>
        <div class="form__row"><label for="g-amount">Certificate</label><select id="g-amount" name="certificate">${Gf.options.map(o => `<option>${esc(o.label)}${o.amount ? ` ($${o.amount})` : ''}</option>`).join('')}</select></div>
        <div class="form__row"><label for="g-custom">Amount, if "any amount"</label><input id="g-custom" name="amount" inputmode="numeric" placeholder="$"></div>
        <div class="form__row"><label for="g-when">Needed by</label><input id="g-when" name="needed_by" type="date"></div>
      </div>
      <div class="form__row"><label for="g-msg">Message to print on the certificate (optional)</label><textarea id="g-msg" name="message" rows="3"></textarea></div>
      <button class="btn btn--solid" type="submit">Send request</button>
      <p class="form__status" role="status" aria-live="polite"></p>
      <p class="muted">I'll reply within one business day with payment details and the certificate.</p>
    </form>
  </div>
</section>`
}); });

// Locations guide
add('/locations/', rel => { const L = SITE.locations; return layout({
  rel, pagePath: '/locations/', title: 'Where to shoot | Southern Oregon photo locations', meta: L.meta, ogImage: L.places[0].images[0],
  body: `
<section class="page-head">
  <p class="eyebrow">Location guide</p>
  <h1 class="display display--dark">Where to shoot</h1>
  <p class="lede center">${esc(L.intro)}</p>
</section>
<section class="section">
  ${L.places.map((pl, i) => `<article class="place" id="${slugify(pl.name)}">
    <div class="place__text">
      <p class="eyebrow">${esc(pl.tag)}</p>
      <h2 class="section-title">${esc(pl.name)}</h2>
      <p>${esc(pl.text)}</p>
      <p class="muted"><strong>Best for:</strong> ${esc(pl.best)}</p>
      <a class="btn" href="${rel('/book/')}">Book here</a>
    </div>
    <div class="place__photos">${pl.images.map((id, k) => `<a class="place__photo" href="${rel(`/images/${id}-${SIZES[SIZES.length - 1]}.jpg`)}" data-lightbox data-index="${k}">${img(rel, id, { sizes: '(min-width: 900px) 20vw, 33vw', maxw: 1000, alt: `${pl.name} photo session` })}</a>`).join('')}</div>
  </article>`).join('')}
</section>
<section class="section center">
  <p class="eyebrow">Somewhere else in mind?</p>
  <h2 class="section-title">Your spot works too</h2>
  <p class="lede">A backyard, a favorite trail, the place you met. Tell me about it when you book and I'll plan around the light there.</p>
  <a class="btn btn--solid" href="${rel('/book/')}">Book a session</a>
</section>`
}); });

// Senior questionnaire
add('/senior-questionnaire/', rel => layout({
  rel, pagePath: '/senior-questionnaire/', title: 'Senior session questionnaire', meta: SITE.seniorQuestionnaire.meta, ogImage: SITE.galleries['anna'].cover,
  body: `
<section class="page-head">
  <p class="eyebrow">Seniors</p>
  <h1 class="display display--dark">Get to know me</h1>
  <p class="lede center">${esc(SITE.seniorQuestionnaire.intro)}</p>
</section>
<section class="section section--narrow">
  <form class="form" id="senior-form" name="senior-questionnaire" method="POST" data-netlify="true" netlify-honeypot="bot-field" action="/thanks/">
    <input type="hidden" name="form-name" value="senior-questionnaire">
    <p class="hp"><label>Don't fill this out: <input name="bot-field"></label></p>
    <div class="form__grid">
      <div class="form__row"><label for="q-name">Your name</label><input id="q-name" name="name" required autocomplete="name"></div>
      <div class="form__row"><label for="q-email">Email</label><input id="q-email" name="email" type="email" required autocomplete="email"></div>
      <div class="form__row"><label for="q-school">School & graduation year</label><input id="q-school" name="school" placeholder="e.g. South Medford, class of 2027"></div>
      <div class="form__row"><label for="q-date">Session date, if booked</label><input id="q-date" name="session_date" type="date"></div>
    </div>
    <div class="form__row"><label for="q-three">Three words your friends would use to describe you</label><input id="q-three" name="three_words"></div>
    <div class="form__row"><label for="q-into">What are you into? Sports, music, art, cars, animals, anything</label><textarea id="q-into" name="interests" rows="3"></textarea></div>
    <div class="form__row"><label for="q-vibe">What vibe do you want for your photos?</label><select id="q-vibe" name="vibe"><option>Natural and outdoorsy</option><option>Urban and editorial</option><option>Soft and dreamy</option><option>Bold and moody</option><option>A mix, surprise me</option></select></div>
    <div class="form__row"><label for="q-places">Any places that mean something to you, or spots you've always wanted photos at?</label><textarea id="q-places" name="places" rows="3"></textarea></div>
    <div class="form__row"><label for="q-props">Props, pets, instruments, a car, a letterman jacket?</label><input id="q-props" name="props"></div>
    <div class="form__row"><label for="q-outfits">Outfit ideas so far (bring 2 or 3)</label><textarea id="q-outfits" name="outfits" rows="2"></textarea></div>
    <div class="form__row"><label for="q-nervous">How do you feel about being in front of a camera?</label><select id="q-nervous" name="camera_comfort"><option>Love it</option><option>Fine with it</option><option>A little nervous</option><option>Really nervous, please help</option></select></div>
    <div class="form__row"><label for="q-music">Music to play during the session</label><input id="q-music" name="music" placeholder="Artist, playlist, or 'you pick'"></div>
    <div class="form__row"><label for="q-else">Anything else I should know?</label><textarea id="q-else" name="notes" rows="3"></textarea></div>
    <button class="btn btn--solid" type="submit">Send it over</button>
    <p class="form__status" role="status" aria-live="polite"></p>
  </form>
</section>`
}));

// Client galleries
add('/client-galleries/', rel => layout({
  rel, pagePath: '/client-galleries/', title: 'Client galleries', meta: SITE.clientGalleries.meta, ogImage: SITE.home.cta.image,
  body: `
<section class="page-head">
  <p class="eyebrow">For clients</p>
  <h1 class="display display--dark">Find your gallery</h1>
  <p class="lede center">${esc(SITE.clientGalleries.intro)}</p>
  ${B.clientGalleriesUrl ? `<p class="center"><a class="btn btn--solid" href="${esc(B.clientGalleriesUrl)}" target="_blank" rel="noopener">Open client galleries</a></p>` : ''}
</section>
<section class="section section--narrow">
  <h2 class="section-title center">Can't find your link?</h2>
  <form class="form" id="gallery-form" name="gallery-lookup" method="POST" data-netlify="true" netlify-honeypot="bot-field" action="/thanks/">
    <input type="hidden" name="form-name" value="gallery-lookup">
    <p class="hp"><label>Don't fill this out: <input name="bot-field"></label></p>
    <div class="form__grid">
      <div class="form__row"><label for="l-name">Name the session was booked under</label><input id="l-name" name="name" required></div>
      <div class="form__row"><label for="l-email">Email to send the link to</label><input id="l-email" name="email" type="email" required></div>
      <div class="form__row"><label for="l-type">Session</label><select id="l-type" name="session"><option>Family</option><option>Couple</option><option>Senior</option><option>Elopement or wedding</option><option>Concert or event</option><option>Other</option></select></div>
      <div class="form__row"><label for="l-date">Roughly when was it?</label><input id="l-date" name="when" placeholder="e.g. October 2026"></div>
    </div>
    <button class="btn btn--solid" type="submit">Send me my link</button>
    <p class="form__status" role="status" aria-live="polite"></p>
  </form>
  <dl class="faq" style="margin-top:3rem">
    <div class="faq__item"><dt>How long is my gallery online?</dt><dd>12 months from delivery. Download everything you love before then; after that I can restore it for a small fee.</dd></div>
    <div class="faq__item"><dt>Can I order prints?</dt><dd>Yes. Order straight from the gallery, or use your printing rights with any lab you like.</dd></div>
    <div class="faq__item"><dt>Can I share it?</dt><dd>Send the link and password to anyone you want. Downloads are full resolution and watermark-free.</dd></div>
  </dl>
</section>`
}));

// Contact
add('/contact/', rel => layout({
  rel, pagePath: '/contact/', title: 'Contact', meta: SITE.contact.meta, ogImage: SITE.contact.image,
  body: `
<section class="section split">
  <div class="split__img">${img(rel, SITE.contact.image, { sizes: '(min-width: 900px) 45vw, 100vw', maxw: 1000, alt: '', eager: true })}</div>
  <div class="split__text">
    <p class="eyebrow">Contact</p>
    <h1 class="section-title">${esc(SITE.contact.title)}</h1>
    <p>Have a question, a venue, or an idea? Send me a note and I'll get back to you within one business day. Ready to pick a date? <a href="${rel('/book/')}">Book a session</a> instead.</p>
    <form class="form" id="contact-form" name="contact" method="POST" data-netlify="true" netlify-honeypot="bot-field" action="/thanks/">
      <input type="hidden" name="form-name" value="contact">
      <p class="hp"><label>Don't fill this out: <input name="bot-field"></label></p>
      <div class="form__row"><label for="c-name">Name</label><input id="c-name" name="name" required autocomplete="name"></div>
      <div class="form__row"><label for="c-email">Email</label><input id="c-email" name="email" type="email" required autocomplete="email"></div>
      <div class="form__row"><label for="c-phone">Phone (optional)</label><input id="c-phone" name="phone" type="tel" autocomplete="tel"></div>
      <div class="form__row"><label for="c-type">What are you interested in?</label><select id="c-type" name="interest"><option>Family portraits</option><option>Couples portraits</option><option>Senior portraits</option><option>Elopement or wedding</option><option>Branding or a custom session</option><option>Concert or event</option><option>Something else</option></select></div>
      <div class="form__row"><label for="c-msg">Message</label><textarea id="c-msg" name="message" rows="5" required></textarea></div>
      <button class="btn btn--solid" type="submit">Send message</button>
      <p class="form__status" role="status" aria-live="polite"></p>
    </form>
    <p class="muted">Prefer Instagram? <a href="${esc(B.instagram)}" target="_blank" rel="noopener">@matty_h_photography</a></p>
  </div>
</section>`
}));

// Thanks (form redirect target)
add('/thanks/', rel => layout({ rel, pagePath: '/thanks/', title: 'Thanks', meta: 'Message received.', body: `
<section class="page-head"><p class="eyebrow">Got it</p><h1 class="display display--dark">Thanks, talk soon</h1><p class="lede center">Your message is in. I'll get back to you within one business day.</p><p class="center"><a class="btn" href="${rel('/')}">Back home</a></p></section>` }));

// Booking page
add('/book/', rel => {
  const cfg = { ...SITE.booking, preview: PREVIEW, packages: SITE.packages.map(p => ({ id: p.id, name: p.name, priceLabel: p.priceLabel, duration: p.duration, deposit: p.deposit, depositNote: p.depositNote, consult: !!p.consult, points: p.points })) };
  return layout({
    rel, pagePath: '/book/', title: 'Book a session', meta: 'Book a family, couples, senior, elopement or branding session with Matty H Photography in Southern Oregon. Pick a package and a date, and get a confirmation within one business day.', ogImage: SITE.packages[0].image,
    head: `<script>window.BOOKING_CONFIG=${JSON.stringify(cfg)};</script>`,
    body: `
<section class="page-head">
  <p class="eyebrow">Booking</p>
  <h1 class="display display--dark">Book a session</h1>
  <p class="lede center">Pick a package, choose a date that works for you, and tell me a little about what you have in mind. I confirm every request personally within one business day.</p>
</section>
<section class="section booking" id="booking">
<div class="booking__layout">
<div class="booking__main">
  <ol class="booking__progress" aria-label="Progress">
    <li class="is-current" data-step="1">Session</li><li data-step="2">Date & time</li><li data-step="3">Details</li><li data-step="4">Done</li>
  </ol>

  <div class="booking__step" data-step="1">
    <h2 class="section-title">Choose your session</h2>
    <div class="choices" role="radiogroup" aria-label="Session type">
      ${SITE.packages.map(p => `<label class="choice"><input type="radio" name="package" value="${p.id}"><span class="choice__body"><span class="choice__name">${esc(p.name)}</span><span class="choice__price">${esc(p.priceLabel)}</span><span class="choice__meta">${esc(p.duration)}${p.consult ? ' · starts with a consultation call' : ''}</span></span></label>`).join('')}
    </div>
    <div class="booking__actions"><a class="muted" href="${rel('/investment/')}">Compare packages</a><button class="btn btn--solid" type="button" data-next disabled>Continue</button></div>
  </div>

  <div class="booking__step" data-step="2" hidden>
    <h2 class="section-title" id="step2-title">Pick a date</h2>
    <p class="muted" id="step2-help"></p>
    <div class="cal" id="cal">
      <div class="cal__head"><button type="button" class="cal__nav" data-month="-1" aria-label="Previous month">‹</button><strong id="cal-title"></strong><button type="button" class="cal__nav" data-month="1" aria-label="Next month">›</button></div>
      <div class="cal__grid" id="cal-grid" role="grid"></div>
    </div>
    <div id="slots" class="slots" hidden>
      <p class="eyebrow">Time</p>
      <div class="slots__list" role="radiogroup" aria-label="Time of day"></div>
    </div>
    <div class="booking__actions"><button class="btn" type="button" data-back>Back</button><button class="btn btn--solid" type="button" data-next disabled>Continue</button></div>
  </div>

  <div class="booking__step" data-step="3" hidden>
    <h2 class="section-title">Your details</h2>
    <form class="form" id="booking-form" name="booking" method="POST" data-netlify="true" netlify-honeypot="bot-field" action="/thanks/">
      <input type="hidden" name="form-name" value="booking">
      <input type="hidden" name="package" id="f-package"><input type="hidden" name="date" id="f-date"><input type="hidden" name="time" id="f-time">
      <p class="hp"><label>Don't fill this out: <input name="bot-field"></label></p>
      <div class="form__grid">
        <div class="form__row"><label for="b-name">Name</label><input id="b-name" name="name" required autocomplete="name"></div>
        <div class="form__row"><label for="b-email">Email</label><input id="b-email" name="email" type="email" required autocomplete="email"></div>
        <div class="form__row"><label for="b-phone">Phone</label><input id="b-phone" name="phone" type="tel" required autocomplete="tel"></div>
        <div class="form__row"><label for="b-people">Who's in the photos?</label><input id="b-people" name="people" placeholder="e.g. the two of us, family of 4, me + my dog"></div>
        <div class="form__row form__row--consult" hidden><label for="b-eventdate">Event date (if known)</label><input id="b-eventdate" name="event_date" type="date"></div>
        <div class="form__row"><label for="b-location">Location idea (optional)</label><input id="b-location" name="location" placeholder="A favorite spot, or leave it to me"></div>
      </div>
      <div class="form__row"><label for="b-notes">Anything else I should know?</label><textarea id="b-notes" name="notes" rows="4" placeholder="Vibe, must-have shots, questions, how you heard about me…"></textarea></div>
      <label class="check"><input type="checkbox" id="b-agree" required> I understand this is a booking request, not a confirmed booking. <span id="agree-detail">The date is held once Matt confirms and the deposit is paid.</span></label>
      <div class="booking__actions"><button class="btn" type="button" data-back>Back</button><button class="btn btn--solid" type="submit" id="b-submit">Send booking request</button></div>
      <p class="form__status" role="status" aria-live="polite"></p>
    </form>
  </div>

  <div class="booking__step booking__done" data-step="4" hidden>
    <p class="eyebrow">Request sent</p>
    <h2 class="section-title">You're on the calendar (pending)</h2>
    <p id="done-summary" class="lede"></p>
    <p id="done-text" data-standard="${esc(SITE.booking.confirmText)}" data-consult="${esc(SITE.booking.confirmTextConsult)}">${esc(SITE.booking.confirmText)}</p>
    <p id="done-links"><a class="btn" href="${rel('/experience/')}">What happens next</a> <a class="btn" href="${rel('/blog/preparing-for-a-photoshoot/')}">How to prepare</a> <a class="btn btn--solid" id="done-senior" href="${rel('/senior-questionnaire/')}" hidden>Fill in the questionnaire</a></p>
  </div>

  <div class="booking__calcom" id="calcom" hidden></div>
</div>
<aside class="booking__aside" id="summary" aria-label="Your booking">
  <p class="eyebrow">Your session</p>
  <div class="summary" data-empty>
    <p class="summary__placeholder muted">Pick a package to see what's included, the deposit, and what happens next.</p>
    <div class="summary__body" hidden>
      <h2 class="summary__name" id="s-name"></h2>
      <p class="summary__price" id="s-price"></p>
      <ul class="summary__points" id="s-points"></ul>
      <dl class="summary__meta">
        <div><dt>Date</dt><dd id="s-date">Not chosen yet</dd></div>
        <div><dt>Time</dt><dd id="s-time">Not chosen yet</dd></div>
        <div><dt>Deposit to hold the date</dt><dd id="s-deposit"></dd></div>
      </dl>
    </div>
    <p class="summary__note muted">Starting price. The final cost can change with session length, travel distance, prints and any extras we agree on. I'll confirm the total before anything is due.</p>
    <p class="summary__promise">${esc(SITE.booking.promise)} The date is yours once the deposit is in, and the balance is due on the day.</p>
    <p class="summary__links muted"><a href="${rel('/investment/')}">Compare packages</a> · <a href="${rel('/experience/')}">How a session works</a></p>
  </div>
</aside>
</div>
</section>
<script src="${rel('/js/booking.js')}" defer></script>
${PREVIEW ? HOT_SNIPPET : ''}`
  });
});

// Blog index
add('/blog/', rel => layout({
  rel, pagePath: '/blog/', title: 'Blog | Oregon Photographer Blog', meta: 'Photography insights, gear, concerts, and portraits. The Matty H Photography blog.', ogImage: POSTS[0].cover,
  body: `
<section class="page-head"><p class="eyebrow">Journal</p><h1 class="display display--dark">Blog</h1><p class="lede center">Notes on concerts, portraits, gear and the business of photography.</p></section>
<section class="section"><div class="cards cards--posts">${POSTS.map(p => `<a class="card" href="${rel(`/blog/${p.slug}/`)}">
  <div class="card__img">${img(rel, p.cover, { sizes: '(min-width: 900px) 33vw, 100vw', maxw: 1000, alt: '' })}</div>
  <p class="eyebrow">${esc(p.category)} · ${fmtDate(p.date)}</p>
  <h2 class="card__title card__title--post">${esc(p.title)}</h2>
  <span class="card__link">Read</span></a>`).join('')}</div></section>`
}));

// Blog posts
for (const p of POSTS) {
  add(`/blog/${p.slug}/`, rel => {
    const others = POSTS.filter(o => o.slug !== p.slug).slice(0, 2);
    return layout({
      rel, pagePath: `/blog/${p.slug}/`, title: p.title, meta: p.meta, ogImage: p.cover,
      jsonld: { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, datePublished: p.date, author: { '@type': 'Person', name: B.owner }, image: `${B.url}/images/${p.cover}-1500.jpg`, description: p.meta },
      body: `
<article class="post">
  <div class="post__cover">${img(rel, p.cover, { sizes: '100vw', eager: true, alt: '' })}</div>
  <header class="post__head"><p class="eyebrow"><a href="${rel('/blog/')}">Blog</a> · ${esc(p.category)}</p><h1 class="section-title">${esc(p.title)}</h1><p class="muted">${fmtDate(p.date)}</p></header>
  <div class="post__body prose">${markdown(p.body, rel)}</div>
  <footer class="post__foot"><p class="muted">${p.tags.map(esc).join(' · ')}</p></footer>
</article>
<section class="section section--narrow"><p class="eyebrow center">Keep reading</p><div class="cards cards--2">${others.map(o => `<a class="card" href="${rel(`/blog/${o.slug}/`)}"><div class="card__img">${img(rel, o.cover, { sizes: '(min-width: 900px) 33vw, 100vw', maxw: 1000 })}</div><p class="eyebrow">${esc(o.category)} · ${fmtDate(o.date)}</p><h2 class="card__title card__title--post">${esc(o.title)}</h2></a>`).join('')}</div></section>
${cta(rel, { image: SITE.home.cta.image })}`
    });
  });
}

// 404
add('/404.html', rel => layout({ rel, pagePath: '/404.html', title: 'Page not found', meta: 'Page not found.', body: `
<section class="section split">
  <div class="split__img">${img(rel, SITE.galleries['the-wonder-years'].images[3] || SITE.home.cta.image, { sizes: '(min-width: 900px) 45vw, 100vw', maxw: 1000, alt: '', eager: true })}</div>
  <div class="split__text">
    <p class="eyebrow">404</p>
    <h1 class="section-title">That page wandered off</h1>
    <p>Probably into the pit. Here's where most people were headed:</p>
    <p><a class="btn btn--solid" href="${rel('/book/')}">Book a session</a> <a class="btn" href="${rel('/portraits/')}">Portraits</a> <a class="btn" href="${rel('/concerts/')}">Concerts</a> <a class="btn" href="${rel('/')}">Home</a></p>
  </div>
</section>` }));

// The artifact viewer's "hot" snippet keeps typed form values across republishes (preview only).
const HOT_SNIPPET = `<script type="module">const h=self.claude?.hot,$=i=>document.getElementById(i),v=e=>/checkbox|radio/.test(e.type)?e.checked:e.value,was={},t={},L=new Promise(r=>addEventListener('DOMContentLoaded',r)).then(()=>document.querySelectorAll('input,textarea,select').forEach(e=>{if(/^[cr]|-o/.test(e.type)||!/[^a-z](file|select-m.*|pass(wd|words?|code|phrase|port)?|pwd|[a-z]*(secret|token)|(api|private)[\\W_]*keys?|cc(n.*)?|(credit|debit)?card(n.*)?|cv[vc]|security[\\W_]*(code|num.*)|ssn|iban|pin(code)?|t?otp|(account|routing)[\\W_]*n(um(ber)?|o)|one-time)[^a-z]/i.test(['',e.type,e.id,e.name,e.autocomplete,e.ariaLabel,e.placeholder,e.labels?.[0]?.textContent,''].join().replace(/[A-Z]+/g,c=>' '+c)))was[e.id]=v(e)}));let n=0;for(const x of['keydown','pointerdown'])addEventListener(x,e=>e.isTrusted&&(n=0),true);addEventListener('input',e=>{t[e.target.id]=1;h?.snapshot(()=>({_:Object.keys(t).filter(i=>i in was&&$(i)).map(i=>[i,was[i],v($(i))]),n:n+1}))},true);h?.ready(async d=>{await L;if((n=d.n|0)<9)d._?.forEach(([i,a,b])=>{const e=$(i),c=e&&v(e);if(e&&was[i]===a&&c!==b)if(b===!!b)e.click();else if(e.value=b,e.value!==b)e.value=c;else for(const x of['input','change'])e.dispatchEvent(new Event(x,{bubbles:true}))})})</script>`;

// ---------- write ----------
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const { pagePath, fn } of pages) {
  const rel = makeRel(pagePath);
  const html = fn(rel);
  const file = pagePath.endsWith('.html') ? path.join(OUT, pagePath) : path.join(OUT, pagePath, 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}
// static assets
for (const d of ['css', 'js']) {
  fs.mkdirSync(path.join(OUT, d), { recursive: true });
  for (const f of fs.readdirSync(path.join(ROOT, 'src', d))) fs.copyFileSync(path.join(ROOT, 'src', d, f), path.join(OUT, d, f));
}
fs.copyFileSync(path.join(ROOT, 'src/favicon.svg'), path.join(OUT, 'favicon.svg'));
fs.mkdirSync(path.join(OUT, 'images'), { recursive: true });
let bytes = 0;
for (const id of usedImages) for (const s of SIZES) {
  const f = `${id}-${s}.jpg`;
  const src = path.join(ROOT, 'images', f);
  if (fs.existsSync(src)) { fs.copyFileSync(src, path.join(OUT, 'images', f)); bytes += fs.statSync(src).size; }
}
if (!PREVIEW) {
  const urls = pages.map(p => p.pagePath).filter(p => !p.endsWith('.html') && p !== '/thanks/');
  fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${B.url}${u}</loc></url>`).join('\n')}\n</urlset>\n`);
  fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${B.url}/sitemap.xml\n`);
}
console.log(`${PREVIEW ? 'preview' : 'production'} build: ${pages.length} pages, ${usedImages.size} images (${(bytes / 1e6).toFixed(1)} MB) -> ${path.relative(ROOT, OUT)}/`);
