// Page templates. Every page on the site is produced by one of these
// functions; edit the markup here and the styles in static/css/style.css.

import { escapeHtml as e, dates } from '../src/util.mjs';
import { inlineMarkdown } from '../src/markdown.mjs';

const ICON_MOON = '<svg class="icon-moon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
const ICON_SUN = '<svg class="icon-sun" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

function isActive(navUrl, path) {
  if (navUrl === '/') return path === '/';
  return path.startsWith(navUrl);
}

// ------------------------------------------------------------- layout

export function layout(site, page, content) {
  const title = page.title ? `${page.title} · ${site.title}` : site.title;
  const description = page.description || site.description || '';
  const canonical = site.url + page.path;
  const navPath = page.section || page.path;
  const nav = site.nav
    .map((n) => `<a href="${e(n.url)}"${isActive(n.url, navPath) ? ' aria-current="page"' : ''}>${e(n.label)}</a>`)
    .join('');

  return `<!doctype html>
<html lang="${e(site.lang || 'en')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(title)}</title>
<meta name="description" content="${e(description)}">
<link rel="canonical" href="${e(canonical)}">
<meta property="og:type" content="${page.type === 'article' ? 'article' : 'website'}">
<meta property="og:title" content="${e(page.title || site.title)}">
<meta property="og:description" content="${e(description)}">
<meta property="og:url" content="${e(canonical)}">
<meta property="og:site_name" content="${e(site.title)}">
<meta name="color-scheme" content="light dark">
<script>try{var t=localStorage.getItem('theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;1,400&display=swap">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="/css/style.css">
<link rel="icon" href="/images/logo.png">
<link rel="alternate" type="application/atom+xml" title="${e(site.title)}" href="/feed.xml">
</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap">
    <a class="brand" href="/">${e(site.title)}</a>
    <nav class="site-nav" aria-label="Main">
      ${nav}
      <button class="theme-toggle" type="button" aria-label="Toggle dark mode" title="Toggle dark mode">${ICON_MOON}${ICON_SUN}</button>
    </nav>
  </div>
</header>
<main id="main">
${content}
</main>
<footer class="site-footer">
  <div class="wrap">
    <span>© ${site.copyrightYears} ${e(site.author.name)}</span>
    <span><a href="/feed.xml">RSS</a></span>
  </div>
</footer>
<script src="/js/site.js" defer></script>
</body>
</html>
`;
}

// ------------------------------------------------------------- pieces

function postList(posts, dateFormat) {
  if (!posts.length) return '<p class="empty">Nothing here yet.</p>';
  return `<ul class="post-list">
${posts
  .map(
    (p) => `  <li>
    <time datetime="${dates.iso(p.date)}">${dateFormat(p.date)}</time>
    <a href="${e(p.url)}">${e(p.title)}</a>${tagList(p.tags)}
  </li>`,
  )
  .join('\n')}
</ul>`;
}

function tagList(tags) {
  if (!tags || !tags.length) return '';
  return ` <span class="tags">${tags.map((t) => `<span class="tag">${e(t)}</span>`).join('')}</span>`;
}

function linkList(links) {
  return links
    .filter((l) => l.url)
    .map((l) => `<a href="${e(l.url)}">${e(l.label)}</a>`)
    .join('');
}

// ------------------------------------------------------------- pages

export function home(site, posts) {
  const a = site.author;
  const recent = posts.slice(0, site.home?.recentPosts ?? 5);
  const sections = (site.home?.sections || [])
    .filter((s) => s.items && s.items.length)
    .map(
      (s) => `
  <section class="section">
    <h2>${e(s.title)}</h2>
    <ul class="cv-list">
${s.items
  .map((it) => `      <li><span class="cv-text">${inlineMarkdown(it.text)}</span>${it.date ? `<span class="cv-date">${e(it.date)}</span>` : ''}</li>`)
  .join('\n')}
    </ul>
  </section>`,
    )
    .join('\n');

  return layout(site, { path: '/', description: site.description }, `
<div class="wrap">
  <section class="intro">
    ${a.photo ? `<img class="avatar" src="${e(a.photo)}" alt="${e(a.name)}" width="240" height="240">` : ''}
    <div class="intro-text">
      <h1>${e(a.name)}</h1>
      ${a.role ? `<p class="role">${inlineMarkdown(a.role)}</p>` : ''}
      <p class="links">${a.location ? `<span class="location">${e(a.location)}</span>` : ''}${linkList(a.links || [])}</p>
    </div>
  </section>

  <div class="bio prose">
    ${(a.bio || []).map((p) => `<p>${inlineMarkdown(p)}</p>`).join('\n    ')}
  </div>

  <section class="section">
    <div class="section-head">
      <h2>Writing</h2>
      <a class="more" href="/writing/">All posts →</a>
    </div>
    ${postList(recent, dates.long)}
  </section>
${sections}
</div>`);
}

export function writing(site, posts) {
  const byYear = new Map();
  for (const p of posts) {
    const y = p.date.getUTCFullYear();
    if (!byYear.has(y)) byYear.set(y, []);
    byYear.get(y).push(p);
  }
  const groups = [...byYear]
    .map(([year, list]) => `
  <section class="year-group">
    <h2 class="year">${year}</h2>
    ${postList(list, dates.short)}
  </section>`)
    .join('\n');

  return layout(site, { title: 'Writing', path: '/writing/', description: `Posts by ${site.author.name}` }, `
<div class="wrap">
  <header class="page-header">
    <h1>Writing</h1>
    <p class="page-sub">${posts.length} post${posts.length === 1 ? '' : 's'}</p>
  </header>
  ${groups}
</div>`);
}

export function post(site, p, { newer, older }) {
  const toc = p.toc.length >= 2
    ? `<aside class="toc" aria-label="On this page">
    <div class="toc-inner">
      <p class="toc-title">On this page</p>
      <ol>
${p.toc.map((t) => `        <li class="l${t.level}"><a href="#${e(t.id)}">${t.html}</a></li>`).join('\n')}
      </ol>
    </div>
  </aside>`
    : '';

  const navLink = (q, label, cls) =>
    q ? `<a class="${cls}" href="${e(q.url)}"><span class="label">${label}</span><span class="title">${e(q.title)}</span></a>` : '<span></span>';

  return layout(site, { title: p.title, path: p.url, section: '/writing/', description: p.description, type: 'article' }, `
<div class="wrap post-layout">
  <article class="post">
    <header class="post-header">
      <p class="post-meta"><time datetime="${dates.iso(p.date)}">${dates.long(p.date)}</time><span class="dot">·</span>${p.minutes} min read${p.published ? '' : '<span class="dot">·</span><span class="draft">draft</span>'}</p>
      <h1>${e(p.title)}</h1>${p.tags.length ? `\n      <p class="post-tags">${tagList(p.tags)}</p>` : ''}
    </header>
    <div class="prose">
${p.html}
    </div>
    <nav class="post-nav" aria-label="More posts">
      ${navLink(older, '← Older', 'prev')}
      ${navLink(newer, 'Newer →', 'next')}
    </nav>
  </article>
  ${toc}
</div>`);
}

export function notFound(site) {
  return layout(site, { title: 'Not found', path: '/404.html' }, `
<div class="wrap">
  <header class="page-header">
    <h1>Page not found</h1>
    <p class="page-sub">The page you are looking for doesn't exist or has moved.</p>
  </header>
  <p><a class="more" href="/">← Back home</a></p>
</div>`);
}
