// A tiny build-time syntax highlighter.
// Each language is a list of [class, RegExp] rules; the first rule that
// matches at the earliest position wins. Rules must not use capturing groups.

import { escapeHtml } from './util.mjs';

const words = (list) => new RegExp(`\\b(?:${list.trim().split(/\s+/).join('|')})\\b`);

const STR_DQ = /"(?:\\.|[^"\\\n])*"/;
const STR_SQ = /'(?:\\.|[^'\\\n])*'/;
const NUMBER = /\b(?:0[xX][0-9a-fA-F]+|0[bB][01]+|\d+(?:\.\d+)?)[uUlLfF]*\b/;
const FUNC = /\b[A-Za-z_]\w*(?=\s*\()/;

const LANGS = {
  c: [
    ['comment', /\/\/[^\n]*|\/\*[\s\S]*?\*\//],
    ['meta', /^[ \t]*#[ \t]*[a-z]+[^\n]*/],
    ['string', new RegExp(`${STR_DQ.source}|${STR_SQ.source}`)],
    ['keyword', words(`if else for while do return switch case break continue goto default sizeof
      struct union enum typedef static const extern volatile inline register signed unsigned
      class public private protected namespace template typename new delete this using`)],
    ['type', words(`void char short int long float double bool size_t ssize_t off_t uintptr_t
      uint8_t uint16_t uint32_t uint64_t int8_t int16_t int32_t int64_t FILE NULL nullptr true false`)],
    ['number', NUMBER],
    ['func', FUNC],
  ],
  python: [
    ['comment', /#[^\n]*/],
    ['string', /\b[rRbBfFuU]{1,2}(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/],
    ['meta', /@[A-Za-z_][\w.]*/],
    ['keyword', words(`and as assert async await break class continue def del elif else except
      finally for from global if import in is lambda nonlocal not or pass raise return try while with yield`)],
    ['type', words('True False None self')],
    ['builtin', words('print len range int str bytes hex chr ord open list dict set tuple isinstance super')],
    ['number', NUMBER],
    ['func', FUNC],
  ],
  bash: [
    ['comment', /(?:^|[ \t])#[^\n]*/],
    ['string', /"(?:\\.|[^"\\])*"|'[^']*'/],
    ['var', /\$(?:\{[^}\n]*\}|\w+|[@#?$!*-])/],
    ['keyword', words('if then else elif fi for while until do done case esac in function return export local sudo')],
    ['meta', /^[ \t]*(?:\$|[\w-]+>)(?= )/],
  ],
  asm: [
    ['comment', /;[^\n]*|\/\/[^\n]*/],
    ['string', STR_DQ],
    ['meta', /<[\w@.+-]+>/],
    ['keyword', words(`mov movzx movsx movabs lea push pop call ret leave enter jmp je jne jz jnz jg jge jl jle
      ja jae jb jbe add sub xor and or not neg inc dec cmp test syscall int nop imul idiv mul div
      shl shr sar rol ror cdq cqo xchg endbr64`)],
    ['type', /\b(?:[re]?(?:ax|bx|cx|dx|si|di|sp|bp|ip)|r(?:[89]|1[0-5])[dwb]?|[abcd][lh]|[sd]il|[sb]pl|[xyz]mm\d+)\b/],
    ['number', /\b(?:0x[0-9a-fA-F]+|\d+)\b/],
  ],
  js: [
    ['comment', /\/\/[^\n]*|\/\*[\s\S]*?\*\//],
    ['string', /`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/],
    ['keyword', words(`const let var function return if else for while do switch case break continue new
      class extends import export from default async await try catch finally throw typeof instanceof of in`)],
    ['type', words('true false null undefined this')],
    ['number', NUMBER],
    ['func', FUNC],
  ],
};

const ALIASES = {
  h: 'c', cc: 'c', cpp: 'c', 'c++': 'c', hpp: 'c',
  py: 'python', python3: 'python',
  sh: 'bash', shell: 'bash', console: 'bash', zsh: 'bash',
  nasm: 'asm', x86asm: 'asm', assembly: 'asm', s: 'asm',
  javascript: 'js', mjs: 'js', ts: 'js', typescript: 'js', json: 'js',
};

const COMPILED = {};
function compiled(lang) {
  if (!COMPILED[lang]) {
    const rules = LANGS[lang];
    COMPILED[lang] = {
      classes: rules.map((r) => r[0]),
      re: new RegExp(rules.map((r) => `(${r[1].source})`).join('|'), 'gm'),
    };
  }
  return COMPILED[lang];
}

function tokenize(code, lang) {
  const { classes, re } = compiled(lang);
  re.lastIndex = 0;
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(code))) {
    if (m[0] === '') { re.lastIndex++; continue; }
    out += escapeHtml(code.slice(last, m.index));
    let g = 1;
    while (m[g] === undefined) g++;
    out += `<span class="tk-${classes[g - 1]}">${escapeHtml(m[0])}</span>`;
    last = m.index + m[0].length;
  }
  return out + escapeHtml(code.slice(last));
}

// Detect code pasted from an editor with line numbers ("  1 #include ...").
// The numbers move into a separate gutter so they are not copied.
function splitLineNumbers(code) {
  const lines = code.split('\n');
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  if (lines.length < 3) return null;
  const nums = [];
  const body = [];
  for (const l of lines) {
    const m = l.match(/^\s*(\d+)(?: (.*)|\s*$)/);
    if (!m) return null;
    nums.push(Number(m[1]));
    body.push(m[2] ?? '');
  }
  for (let i = 1; i < nums.length; i++) if (nums[i] !== nums[i - 1] + 1) return null;
  if (!body.some((l) => l.trim())) return null;
  return { nums, code: body.join('\n') };
}

export function highlight(code, lang = '') {
  const label = lang.toLowerCase();
  const key = ALIASES[label] ?? label;
  const ln = splitLineNumbers(code);
  const src = ln ? ln.code : code.replace(/\n+$/, '');
  const body = LANGS[key] ? tokenize(src, key) : escapeHtml(src);
  const showLabel = label && !['plaintext', 'text', 'txt', 'plain'].includes(label);
  const gutter = ln ? `<span class="ln" aria-hidden="true">${ln.nums.join('\n')}</span>` : '';
  return (
    `<div class="code-block">` +
    (showLabel ? `<span class="code-lang">${escapeHtml(label)}</span>` : '') +
    `<pre${ln ? ' class="has-ln"' : ''}>${gutter}<code>${body}</code></pre></div>`
  );
}
