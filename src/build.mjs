// Site generator: posts/*.md + site.json + templates/ + static/  →  _site/
//
//   node src/build.mjs            build the site
//   node src/build.mjs --drafts   also build posts marked `published: false`

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { markdown } from './markdown.mjs';
import { frontMatter, toArray, excerpt, readingMinutes, escapeHtml, dates } from './util.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_site');
const POSTS = path.join(ROOT, 'posts');
const STATIC = path.join(ROOT, 'static');

export async function build({ drafts = false } = {}) {
  const started = Date.now();
  // Fresh import each build so the dev server picks up template edits.
  const tpl = await import(`${pathToFileURL(path.join(ROOT, 'templates/pages.mjs')).href}?t=${started}`);
  const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.json'), 'utf8'));
  site.url = (site.url || '').replace(/\/$/, '');

  const posts = loadPosts({ drafts });
  const firstYear = posts.length ? posts[posts.length - 1].date.getUTCFullYear() : new Date().getUTCFullYear();
  const thisYear = new Date().getUTCFullYear();
  site.copyrightYears = firstYear === thisYear ? `${thisYear}` : `${firstYear}–${thisYear}`;

  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  if (fs.existsSync(STATIC)) fs.cpSync(STATIC, OUT, { recursive: true });
  write('.nojekyll', '');

  write('index.html', tpl.home(site, posts));
  write('writing/index.html', tpl.writing(site, posts));
  posts.forEach((p, i) => {
    write(`${p.slug}/index.html`, tpl.post(site, p, { newer: posts[i - 1], older: posts[i + 1] }));
  });
  write('404.html', tpl.notFound(site));
  write('feed.xml', feed(site, posts.filter((p) => p.published)));
  write('sitemap.xml', sitemap(site, posts.filter((p) => p.published)));

  console.log(`built ${posts.length} posts → _site/ in ${Date.now() - started} ms`);
}

function write(rel, content) {
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function loadPosts({ drafts }) {
  if (!fs.existsSync(POSTS)) return [];
  const posts = [];
  for (const file of fs.readdirSync(POSTS)) {
    if (!file.endsWith('.md')) continue;
    const m = file.match(/^(\d{4}-\d{2}-\d{2})-(.+)\.md$/);
    if (!m) {
      console.warn(`skip ${file}: name it YYYY-MM-DD-slug.md`);
      continue;
    }
    const { data, body } = frontMatter(fs.readFileSync(path.join(POSTS, file), 'utf8'));
    const published = data.published !== false;
    if (!published && !drafts) continue;

    const slug = String(data.slug || m[2]);
    const date = new Date(`${String(data.date || m[1]).slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) {
      console.warn(`skip ${file}: bad date`);
      continue;
    }
    // Posts use `#` for their sections; the page title is the only <h1>.
    const { html, toc } = markdown(body, { headingOffset: 1 });
    posts.push({
      file,
      slug,
      url: `/${slug}/`,
      title: String(data.title || slug),
      date,
      tags: toArray(data.tags),
      published,
      description: String(data.description || excerpt(html)),
      minutes: readingMinutes(html),
      html,
      toc,
    });
  }
  return posts.sort((a, b) => b.date - a.date || b.file.localeCompare(a.file));
}

function feed(site, posts) {
  const updated = posts.length ? posts[0].date : new Date();
  const entries = posts
    .map((p) => `  <entry>
    <title>${escapeHtml(p.title)}</title>
    <link href="${site.url}${p.url}"/>
    <id>${site.url}${p.url}</id>
    <published>${dates.rfc3339(p.date)}</published>
    <updated>${dates.rfc3339(p.date)}</updated>
    <summary>${escapeHtml(p.description)}</summary>
    <content type="html">${escapeHtml(p.html)}</content>
  </entry>`)
    .join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${escapeHtml(site.title)}</title>
  <subtitle>${escapeHtml(site.description || '')}</subtitle>
  <link href="${site.url}/"/>
  <link rel="self" href="${site.url}/feed.xml"/>
  <id>${site.url}/</id>
  <updated>${dates.rfc3339(updated)}</updated>
  <author><name>${escapeHtml(site.author.name)}</name></author>
${entries}
</feed>
`;
}

function sitemap(site, posts) {
  const urls = ['/', '/writing/', ...posts.map((p) => p.url)];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${site.url}${u}</loc></url>`).join('\n')}
</urlset>
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  build({ drafts: process.argv.includes('--drafts') }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
