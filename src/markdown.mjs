// A small Markdown → HTML converter.
// Covers the CommonMark/GFM subset used for writing: headings, paragraphs,
// lists (nested, ordered with any start), fenced and indented code,
// blockquotes, tables, horizontal rules, raw HTML, links, images,
// emphasis, strikethrough, inline code, autolinks and hard line breaks.

import { escapeHtml, escapeText, stripTags } from './util.mjs';
import { highlight } from './highlight.mjs';

const RE = {
  blank: /^[ \t]*$/,
  fence: /^( {0,3})(`{3,}|~{3,})[ \t]*([^\s`]*)[^`]*$/,
  atx: /^ {0,3}(#{1,6})(?:[ \t]+(.*?)|)[ \t]*$/,
  hr: /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/,
  quote: /^ {0,3}>/,
  item: /^([ \t]*)([-*+]|\d{1,9}[.)])(?:([ \t]+)(.*)|[ \t]*$)/,
  html: /^ {0,3}(?:<!--|<\/?(?:address|article|aside|blockquote|details|dialog|div|dl|figure|figcaption|footer|form|h[1-6]|header|hr|iframe|main|nav|ol|p|pre|section|summary|table|tbody|td|th|thead|tr|ul|video|audio|picture|center|style|script)(?=[\s/>]|$))/i,
  setext: /^ {0,3}(=+|-+)[ \t]*$/,
  indented: /^(?: {4}|\t)/,
  tableDelim: /^ {0,3}\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/,
};

function indentOf(line) {
  let n = 0;
  for (const ch of line) {
    if (ch === ' ') n++;
    else if (ch === '\t') n += 4 - (n % 4);
    else break;
  }
  return n;
}

function dedent(line, n) {
  let col = 0;
  let i = 0;
  while (i < line.length && col < n) {
    const ch = line[i];
    if (ch === ' ') col++;
    else if (ch === '\t') col += 4 - (col % 4);
    else break;
    i++;
  }
  return (col > n ? ' '.repeat(col - n) : '') + line.slice(i);
}

function itemInfo(line) {
  if (RE.hr.test(line)) return null;
  const m = line.match(RE.item);
  if (!m) return null;
  const indent = indentOf(m[1]);
  if (indent >= 4) return null;
  const marker = m[2];
  const ordered = /\d/.test(marker);
  const space = m[3] ?? '';
  const pad = !m[4] || space.length > 4 ? 1 : indentOf(space);
  const content = m[4] ? (space.length > 4 ? space.slice(1) + m[4] : m[4]) : '';
  return {
    ordered,
    delim: ordered ? marker.slice(-1) : marker,
    start: ordered ? parseInt(marker, 10) : null,
    content,
    contentIndent: indent + marker.length + pad,
  };
}

function startsBlock(line) {
  return (
    RE.fence.test(line) ||
    RE.atx.test(line) ||
    RE.hr.test(line) ||
    RE.quote.test(line) ||
    RE.html.test(line) ||
    itemInfo(line) !== null
  );
}

function splitRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  return s.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
}

// ---------------------------------------------------------------- blocks

function parseBlocks(lines) {
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    let m;

    if (RE.blank.test(line)) { i++; continue; }

    if ((m = line.match(RE.fence))) {
      const indent = m[1].length;
      const fence = m[2];
      const body = [];
      i++;
      while (i < lines.length) {
        const close = lines[i].match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
        if (close && close[1][0] === fence[0] && close[1].length >= fence.length) { i++; break; }
        body.push(dedent(lines[i], indent));
        i++;
      }
      out.push({ type: 'code', lang: m[3] || '', text: body.join('\n') });
      continue;
    }

    if ((m = line.match(RE.atx))) {
      const text = (m[2] || '').replace(/(?:^|[ \t]+)#+$/, '').trim();
      out.push({ type: 'heading', level: m[1].length, text });
      i++;
      continue;
    }

    if (RE.hr.test(line)) { out.push({ type: 'hr' }); i++; continue; }

    if (RE.quote.test(line)) {
      const body = [];
      while (i < lines.length && !RE.blank.test(lines[i])) {
        const l = lines[i];
        if (RE.quote.test(l)) body.push(l.replace(/^ {0,3}> ?/, ''));
        else if (body.length && !startsBlock(l)) body.push(l);
        else break;
        i++;
      }
      out.push({ type: 'quote', children: parseBlocks(body) });
      continue;
    }

    if (RE.html.test(line)) {
      const body = [];
      while (i < lines.length && !RE.blank.test(lines[i])) body.push(lines[i++]);
      out.push({ type: 'html', text: body.join('\n') });
      continue;
    }

    if (itemInfo(line)) {
      const r = parseList(lines, i);
      out.push(r.node);
      i = r.next;
      continue;
    }

    if (RE.indented.test(line)) {
      const body = [];
      while (i < lines.length && (RE.indented.test(lines[i]) || RE.blank.test(lines[i]))) {
        body.push(dedent(lines[i++], 4));
      }
      while (body.length && RE.blank.test(body[body.length - 1])) body.pop();
      out.push({ type: 'code', lang: '', text: body.join('\n') });
      continue;
    }

    if (
      line.includes('|') && i + 1 < lines.length &&
      lines[i + 1].includes('|') && RE.tableDelim.test(lines[i + 1])
    ) {
      const head = splitRow(line);
      const aligns = splitRow(lines[i + 1]).map((c) =>
        c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : '');
      if (head.length === aligns.length) {
        i += 2;
        const rows = [];
        while (i < lines.length && !RE.blank.test(lines[i]) && lines[i].includes('|')) {
          rows.push(splitRow(lines[i++]));
        }
        out.push({ type: 'table', head, aligns, rows });
        continue;
      }
    }

    // paragraph (or setext heading)
    const para = [line];
    i++;
    let heading = null;
    while (i < lines.length) {
      const l = lines[i];
      if (RE.blank.test(l)) break;
      if ((m = l.match(RE.setext))) { heading = m[1][0] === '=' ? 1 : 2; i++; break; }
      if (startsBlock(l)) break;
      para.push(l);
      i++;
    }
    const text = para.map((l) => l.replace(/^[ \t]+/, '')).join('\n').replace(/[ \t]+$/, '');
    out.push(heading ? { type: 'heading', level: heading, text } : { type: 'para', text });
  }
  return out;
}

function parseList(lines, i) {
  const first = itemInfo(lines[i]);
  const node = { type: 'list', ordered: first.ordered, start: first.start, items: [], loose: false };

  while (i < lines.length) {
    const info = itemInfo(lines[i]);
    if (!info || info.ordered !== first.ordered || info.delim !== first.delim) break;

    const body = [info.content];
    let blankPending = false;
    i++;
    while (i < lines.length) {
      const l = lines[i];
      if (RE.blank.test(l)) { body.push(''); blankPending = true; i++; continue; }
      if (indentOf(l) >= info.contentIndent) {
        body.push(dedent(l, info.contentIndent));
        blankPending = false;
        i++;
        continue;
      }
      if (blankPending || startsBlock(l)) break;
      body.push(l.replace(/^[ \t]+/, '')); // lazy continuation of a paragraph
      i++;
    }

    let trailingBlank = false;
    while (body.length && body[body.length - 1] === '') { body.pop(); trailingBlank = true; }
    const children = parseBlocks(body);
    if (children.length > 1 && body.includes('')) node.loose = true;
    node.items.push(children);

    const next = i < lines.length ? itemInfo(lines[i]) : null;
    if (!next || next.ordered !== first.ordered || next.delim !== first.delim) break;
    if (trailingBlank) node.loose = true;
  }
  return { node, next: i };
}

// ---------------------------------------------------------------- render

function slugify(text) {
  return (
    text
      .toLowerCase()
      .replace(/&[a-z0-9#]+;/gi, '')
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .trim()
      .replace(/\s+/g, '-') || 'section'
  );
}

function uniqueId(text, ctx) {
  const base = slugify(text);
  const n = ctx.ids.get(base) || 0;
  ctx.ids.set(base, n + 1);
  return n ? `${base}-${n}` : base;
}

function renderBlocks(nodes, ctx, tight = false) {
  return nodes.map((n) => renderBlock(n, ctx, tight)).join('\n');
}

function renderBlock(n, ctx, tight) {
  switch (n.type) {
    case 'para': {
      const html = inline(n.text, ctx);
      return tight ? html : `<p>${html}</p>`;
    }
    case 'heading': {
      const level = Math.min(6, n.level + ctx.headingOffset);
      const html = inline(n.text, ctx);
      const text = stripTags(html);
      const id = uniqueId(text, ctx);
      if (level === 2 || level === 3) ctx.toc.push({ level, id, html: text });
      return `<h${level} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true" tabindex="-1">#</a>${html}</h${level}>`;
    }
    case 'code':
      return highlight(n.text, n.lang);
    case 'hr':
      return '<hr>';
    case 'quote':
      return `<blockquote>\n${renderBlocks(n.children, ctx)}\n</blockquote>`;
    case 'html':
      return n.text;
    case 'list': {
      const tag = n.ordered ? 'ol' : 'ul';
      const start = n.ordered && n.start !== 1 ? ` start="${n.start}"` : '';
      const items = n.items.map((ch) => `<li>${renderBlocks(ch, ctx, !n.loose)}</li>`).join('\n');
      return `<${tag}${start}>\n${items}\n</${tag}>`;
    }
    case 'table': {
      const cell = (tag, text, k) => {
        const a = n.aligns[k] ? ` style="text-align:${n.aligns[k]}"` : '';
        return `<${tag}${a}>${inline(text, ctx)}</${tag}>`;
      };
      const head = `<tr>${n.head.map((c, k) => cell('th', c, k)).join('')}</tr>`;
      const rows = n.rows
        .map((r) => `<tr>${n.head.map((_, k) => cell('td', r[k] ?? '', k)).join('')}</tr>`)
        .join('\n');
      return `<div class="table-wrap"><table>\n<thead>${head}</thead>\n<tbody>\n${rows}\n</tbody>\n</table></div>`;
    }
  }
  return '';
}

// ---------------------------------------------------------------- inline

const PUNCT = /[!-/:-@[-`{-~]/;

function findClosingBracket(s, open) {
  let depth = 0;
  for (let k = open; k < s.length; k++) {
    const c = s[k];
    if (c === '\\') { k++; continue; }
    if (c === '`') {
      const run = s.slice(k).match(/^`+/)[0];
      const end = s.indexOf(run, k + run.length);
      if (end !== -1) { k = end + run.length - 1; continue; }
    }
    if (c === '[') depth++;
    else if (c === ']' && --depth === 0) return k;
  }
  return -1;
}

function parseDestination(s, p) {
  let k = p;
  const skip = () => { while (s[k] === ' ' || s[k] === '\n') k++; };
  skip();
  let url;
  if (s[k] === '<') {
    const end = s.indexOf('>', k);
    if (end === -1) return null;
    url = s.slice(k + 1, end);
    k = end + 1;
  } else {
    const start = k;
    let depth = 0;
    while (k < s.length) {
      const c = s[k];
      if (c === '\\') { k += 2; continue; }
      if (/\s/.test(c)) break;
      if (c === '(') depth++;
      else if (c === ')') { if (depth === 0) break; depth--; }
      k++;
    }
    url = s.slice(start, k);
  }
  skip();
  let title = '';
  if (s[k] === '"' || s[k] === "'" || s[k] === '(') {
    const close = s[k] === '(' ? ')' : s[k];
    const end = s.indexOf(close, k + 1);
    if (end === -1) return null;
    title = s.slice(k + 1, end);
    k = end + 1;
    skip();
  }
  if (s[k] !== ')') return null;
  return { url: url.replace(/\\([!-/:-@[-`{-~])/g, '$1'), title, end: k + 1 };
}

const RAW_TAG = /^(?:<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s+[a-zA-Z_:][\w:.-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*\s*\/?>|<!--[\s\S]*?-->)/;
const BARE_URL = /^(?:https?:\/\/|www\.)[^\s<]*[^\s<.,:;"'!?)\]*_~]/;

function inline(src, ctx) {
  const slots = [];
  const put = (html) => `\u0000${slots.push(html) - 1}\u0000`;
  let out = '';
  let i = 0;

  while (i < src.length) {
    const ch = src[i];
    const rest = src.slice(i);
    let m;

    if (ch === '\\' && i + 1 < src.length) {
      const nx = src[i + 1];
      if (nx === '\n') { out += put('<br>\n'); i += 2; continue; }
      if (PUNCT.test(nx)) { out += put(escapeHtml(nx)); i += 2; continue; }
    }

    if (ch === '`') {
      const run = rest.match(/^`+/)[0];
      let j = i + run.length;
      let found = -1;
      while (j < src.length) {
        const k = src.indexOf('`', j);
        if (k === -1) break;
        const r2 = src.slice(k).match(/^`+/)[0];
        if (r2.length === run.length) { found = k; break; }
        j = k + r2.length;
      }
      if (found !== -1) {
        let code = src.slice(i + run.length, found).replace(/\n/g, ' ');
        if (/^ .* $/.test(code) && code.trim()) code = code.slice(1, -1);
        out += put(`<code>${escapeHtml(code)}</code>`);
        i = found + run.length;
        continue;
      }
      out += put(run);
      i += run.length;
      continue;
    }

    if (ch === '<') {
      if ((m = rest.match(/^<((?:https?|mailto|ftp):[^\s<>]+)>/i))) {
        out += put(`<a href="${escapeHtml(m[1])}">${escapeHtml(m[1])}</a>`);
        i += m[0].length;
        continue;
      }
      if ((m = rest.match(/^<([^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)>/))) {
        out += put(`<a href="mailto:${escapeHtml(m[1])}">${escapeHtml(m[1])}</a>`);
        i += m[0].length;
        continue;
      }
      if ((m = rest.match(RAW_TAG))) {
        out += put(m[0]);
        i += m[0].length;
        continue;
      }
    }

    if (ch === '[' || (ch === '!' && src[i + 1] === '[')) {
      const isImage = ch === '!';
      const open = isImage ? i + 1 : i;
      const close = findClosingBracket(src, open);
      if (close !== -1 && src[close + 1] === '(') {
        const dest = parseDestination(src, close + 2);
        if (dest) {
          const text = src.slice(open + 1, close);
          const title = dest.title ? ` title="${escapeHtml(dest.title)}"` : '';
          if (isImage) {
            const alt = escapeHtml(text.replace(/[*_`]/g, ''));
            out += put(`<img src="${escapeHtml(dest.url)}" alt="${alt}"${title} loading="lazy">`);
          } else {
            out += put(`<a href="${escapeHtml(dest.url)}"${title}>${inline(text, ctx)}</a>`);
          }
          i = dest.end;
          continue;
        }
      }
    }

    if ((ch === 'h' || ch === 'w') && !/[\w/]/.test(src[i - 1] || '') && (m = rest.match(BARE_URL))) {
      const href = m[0].startsWith('www.') ? `https://${m[0]}` : m[0];
      out += put(`<a href="${escapeHtml(href)}">${escapeHtml(m[0])}</a>`);
      i += m[0].length;
      continue;
    }

    out += ch;
    i++;
  }

  let html = escapeText(out)
    .replace(/\*\*\*(?=\S)([\s\S]*?\S)\*\*\*/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\p{L}\p{N}_])__(?=\S)([\s\S]*?\S)__(?![\p{L}\p{N}_])/gu, '$1<strong>$2</strong>')
    .replace(/\*(?=[^\s*])([\s\S]*?[^\s*])\*/g, '<em>$1</em>')
    .replace(/(^|[^\p{L}\p{N}_])_(?=[^\s_])([\s\S]*?[^\s_])_(?![\p{L}\p{N}_])/gu, '$1<em>$2</em>')
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>')
    .replace(/ {2,}\n/g, '<br>\n');

  // Slots may contain other slots' markers only via nested inline() calls,
  // which are already resolved, so a single pass is enough.
  return html.replace(/\u0000(\d+)\u0000/g, (_, n) => slots[Number(n)]);
}

// ---------------------------------------------------------------- api

export function markdown(src, { headingOffset = 0 } = {}) {
  const lines = String(src).replace(/\r\n?/g, '\n').replace(/\u0000/g, '�').split('\n');
  const ctx = { headingOffset, toc: [], ids: new Map() };
  const html = renderBlocks(parseBlocks(lines), ctx);
  return { html, toc: ctx.toc };
}

export function inlineMarkdown(src) {
  return inline(String(src).replace(/\u0000/g, '�'), { headingOffset: 0, toc: [], ids: new Map() });
}
