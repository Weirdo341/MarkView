import MarkdownIt from 'markdown-it';
import anchor from 'markdown-it-anchor';
import footnote from 'markdown-it-footnote';
import taskLists from 'markdown-it-task-lists';
import { full as emoji } from 'markdown-it-emoji';
import DOMPurify from 'dompurify';
import ZH from '../locales/zh-CN.json';
import EN from '../locales/en-US.json';
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import python from 'highlight.js/lib/languages/python';
import java from 'highlight.js/lib/languages/java';
import c from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import csharp from 'highlight.js/lib/languages/csharp';
import go from 'highlight.js/lib/languages/go';
import rust from 'highlight.js/lib/languages/rust';
import bash from 'highlight.js/lib/languages/bash';
import shell from 'highlight.js/lib/languages/shell';
import json from 'highlight.js/lib/languages/json';
import yaml from 'highlight.js/lib/languages/yaml';
import xml from 'highlight.js/lib/languages/xml';
import css from 'highlight.js/lib/languages/css';
import scss from 'highlight.js/lib/languages/scss';
import sql from 'highlight.js/lib/languages/sql';
import markdown from 'highlight.js/lib/languages/markdown';
import kotlin from 'highlight.js/lib/languages/kotlin';
import swift from 'highlight.js/lib/languages/swift';
import php from 'highlight.js/lib/languages/php';
import ruby from 'highlight.js/lib/languages/ruby';
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import ini from 'highlight.js/lib/languages/ini';
import diff from 'highlight.js/lib/languages/diff';
import plaintext from 'highlight.js/lib/languages/plaintext';
import powershell from 'highlight.js/lib/languages/powershell';
import lua from 'highlight.js/lib/languages/lua';
import r from 'highlight.js/lib/languages/r';
import katex from 'katex';
import renderMathInElement from 'katex/dist/contrib/auto-render.mjs';
import mermaid from 'mermaid';
import 'katex/dist/katex.min.css';
import './styles/app.css';

const LANGS = {
  javascript, typescript, python, java, c, cpp, csharp, go, rust, bash, shell,
  json, yaml, xml, css, scss, sql, markdown, kotlin, swift, php, ruby,
  dockerfile, ini, diff, plaintext, powershell, lua, r,
};
for (const [name, def] of Object.entries(LANGS)) hljs.registerLanguage(name, def);

const MD_EXTS = ['.md', '.markdown', '.mdown', '.mkd', '.txt'];
const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.bmp'];
const THEMES = ['light', 'dark', 'sepia'];
const UI_SKIP_SELECTOR = '#content, #editor, .article-row, .search-result, #toc, #file-tree, #recent-list, #favorite-list, .search-group-title, .history-preview';
const MERMAID_THEME = { light: 'default', dark: 'dark', sepia: 'neutral' };
const DEFAULT_SIDEBAR_W = 264;

let currentLanguage = 'zh-CN';
let translatingUi = false;
const ZH_TO_KEY = new Map(Object.entries(ZH).map(([key, value]) => [value, key]));
const UI_PHRASES = Object.entries(ZH)
  .filter(([, value]) => /[\u4e00-\u9fff]/.test(value))
  .sort((a, b) => b[1].length - a[1].length);
function t(key) {
  return (currentLanguage === 'en-US' ? EN : ZH)[key] || ZH[key] || key;
}
function tf(key, vars = {}) {
  let out = t(key);
  for (const [name, value] of Object.entries(vars)) out = out.replaceAll('{' + name + '}', String(value));
  return out;
}
function tText(text) {
  if (currentLanguage !== 'en-US' || typeof text !== 'string') return text;
  const key = ZH_TO_KEY.get(text);
  return key ? EN[key] || text : text;
}
function tUiText(text) {
  if (currentLanguage !== 'en-US' || typeof text !== 'string') return text;
  let out = text;
  for (const [key, zh] of UI_PHRASES) {
    if (out.includes(zh)) out = out.split(zh).join(EN[key] || zh);
  }
  return out;
}
function translateUi(root = document.body) {
  if (root.nodeType === Node.TEXT_NODE) {
    if (root.parentElement?.closest(UI_SKIP_SELECTOR)) return;
    const raw = root.nodeValue;
    const trimmed = raw.trim();
    const translated = tUiText(trimmed);
    if (translated !== trimmed) {
      const lead = raw.slice(0, raw.indexOf(trimmed));
      const tail = raw.slice(raw.indexOf(trimmed) + trimmed.length);
      root.nodeValue = lead + translated + tail;
    }
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  if (root.id === 'content' || root.id === 'editor' || root.closest(UI_SKIP_SELECTOR)) return;
  const elements = [root, ...root.querySelectorAll('*')];
  for (const el of elements) {
    if (el.id === 'content' || el.id === 'editor' || el.closest(UI_SKIP_SELECTOR)) continue;
    if (el.dataset.i18n) {
      const value = t(el.dataset.i18n);
      if (el.textContent !== value) el.textContent = value;
    }
    for (const attr of ['title', 'placeholder', 'aria-label']) {
      const key = el.dataset['i18n' + attr[0].toUpperCase() + attr.slice(1)];
      if (key) {
        const value = t(key);
        if (el.getAttribute(attr) !== value) el.setAttribute(attr, value);
      } else if (el.hasAttribute(attr)) {
        const value = tUiText(el.getAttribute(attr));
        if (value !== el.getAttribute(attr)) el.setAttribute(attr, value);
      }
    }
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      return n.parentElement?.closest(UI_SKIP_SELECTOR) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  let node;
  while ((node = walker.nextNode())) translateUi(node);
}
function applyLanguage(lang) {
  currentLanguage = lang === 'en-US' ? 'en-US' : 'zh-CN';
  document.documentElement.lang = currentLanguage;
  translatingUi = true;
  translateUi(document.body);
  translatingUi = false;
  INSERT_DEFS = buildInsertDefs();
  if (typeof updateStats === 'function') updateStats();
  if (typeof updateSaveStatus === 'function') updateSaveStatus();
  if (typeof updateThemeTooltip === 'function') updateThemeTooltip();
  const emptyNote = contentEl.querySelector('.empty-note');
  if (emptyNote) emptyNote.textContent = t('emptyFile');
  contentEl.querySelectorAll('.copy-btn').forEach((b) => { b.textContent = t('copy'); });
  contentEl.querySelectorAll('.blk-delete').forEach((b) => { b.textContent = t('delete'); b.title = t('deleteBlockTip'); });
  contentEl.querySelectorAll('.blk-drag').forEach((b) => { b.title = t('dragBlock'); });
  contentEl.querySelectorAll('.table-cfg-btn').forEach((b) => { b.textContent = t('configure'); b.title = t('tableCfgTip'); });
}
function bindLanguageObserver() {
  new MutationObserver((mutations) => {
    if (translatingUi) return;
    translatingUi = true;
    for (const mutation of mutations) {
      if (mutation.type === 'attributes') translateUi(mutation.target);
      else mutation.addedNodes.forEach((node) => translateUi(node));
    }
    translatingUi = false;
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder', 'aria-label'] });
}
function applyCustomCss(payload) {
  const style = document.getElementById('custom-theme');
  style.textContent = payload && payload.enabled ? payload.css || '' : '';
  style.disabled = !(payload && payload.enabled);
}
function applyDirection(mode) {
  state.directionMode = mode || 'auto';
  const rtl = state.directionMode === 'rtl' || (state.directionMode === 'auto' && /[\u0590-\u08ff]/.test(contentEl.textContent || ''));
  const dir = rtl ? 'rtl' : 'ltr';
  contentEl.dir = dir;
  editor.dir = dir;
  contentEl.classList.toggle('rtl', rtl);
  state.direction = dir;
}

const md = new MarkdownIt({ html: true, linkify: true, typographer: false, breaks: false })
  .use(anchor, {
    slugify: (s) => encodeURIComponent(String(s).trim().toLowerCase().replace(/\s+/g, '-')),
    uniqueSlugStartIndex: 1,
  })
  .use(footnote)
  .use(taskLists, { enabled: false, label: true, labelAfter: true })
  .use(emoji, { shortcuts: {} });
md.renderer.rules.emoji = (tokens, i) =>
  `<span class="emoji" data-emoji=":${tokens[i].markup}:">${tokens[i].content}</span>`;

const HTML_TAGS = [
  'a','abbr','b','blockquote','br','caption','cite','code','col','colgroup','dd','del','details','div','dl','dt',
  'em','figcaption','figure','h1','h2','h3','h4','h5','h6','hr','i','img','input','kbd','li','mark','ol','p','pre',
  'q','s','samp','small','span','strong','sub','summary','sup','table','tbody','td','tfoot','th','thead','tr','u','ul','var',
];
const HTML_ATTRS = [
  'class','id','title','alt','src','href','width','height','colspan','rowspan','align','start','type','open','controls','poster','datetime','cite','checked','disabled',
];
function sanitizeHtmlToken(content) {
  const template = document.createElement('template');
  template.innerHTML = content;
  const clean = DOMPurify.sanitize(template.content, {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS: HTML_TAGS,
    ALLOWED_ATTR: HTML_ATTRS,
    ALLOW_DATA_ATTR: true,
    ALLOW_ARIA_ATTR: true,
    FORBID_ATTR: ['style'],
  });
  clean.querySelectorAll('input').forEach((el) => { if (el.getAttribute('type') !== 'checkbox') el.remove(); });
  clean.querySelectorAll('*').forEach((el) => el.setAttribute('data-mv-html', '1'));
  const box = document.createElement('div');
  box.append(clean);
  return box.innerHTML;
}
md.renderer.rules.html_inline = (tokens, i) => sanitizeHtmlToken(tokens[i].content);
md.renderer.rules.html_block = (tokens, i) => sanitizeHtmlToken(tokens[i].content);

md.inline.ruler.before('text', 'color', (state, silent) => {
  const m = /^\{([a-zA-Z]{3,20}|#[0-9a-fA-F]{3,8})\}\(/.exec(state.src.slice(state.pos));
  if (!m) return false;
  const start = state.pos + m[0].length;
  const close = state.src.indexOf(')', start);
  if (close < 0) return false;
  if (!silent) {
    const open = state.push('color_open', 'span', 1);
    open.attrSet('data-color', m[1]);
    const oldPos = state.pos;
    const oldMax = state.posMax;
    state.pos = start;
    state.posMax = close;
    state.md.inline.tokenize(state);
    state.pos = oldPos;
    state.posMax = oldMax;
    state.push('color_close', 'span', -1);
  }
  state.pos = close + 1;
  return true;
});
md.renderer.rules.color_open = (tokens, i) => `<span style="color:${tokens[i].attrGet('data-color')}" data-color="${tokens[i].attrGet('data-color')}">`;
md.renderer.rules.color_close = () => '</span>';

const EXT_PAIRS = [['==', 'mark'], ['++', 'u'], ['^', 'sup'], ['~', 'sub']];
function mathRegionAt(src, pos, env) {
  const cache = (env.__mathCache || (env.__mathCache = new Map()));
  let regions = cache.get(src);
  if (!regions) {
    regions = [];
    let i = 0;
    let open = -1;
    let openLen = 0;
    while (i < src.length) {
      if (src[i] === '\\') { i += 2; continue; }
      if (src[i] === '$') {
        const len = src[i + 1] === '$' ? 2 : 1;
        if (open < 0) { open = i; openLen = len; i += len; continue; }
        if (len === openLen) { regions.push([open, i + len]); open = -1; i += len; continue; }
        i += 1;
        continue;
      }
      i++;
    }
    if (open >= 0) regions.push([open, src.length]);
    if (cache.size > 200) cache.clear();
    cache.set(src, regions);
  }
  return regions.some(([a, b]) => pos >= a && pos < b);
}
md.inline.ruler.after('strikethrough', 'mv_ext', (state, silent) => {
  if (mathRegionAt(state.src, state.pos, state.env)) return false;
  const rest = state.src.slice(state.pos);
  for (const [d, tag] of EXT_PAIRS) {
    if (!rest.startsWith(d)) continue;
    if (d === '~' && (rest[1] === '~' || (state.pos > 0 && state.src[state.pos - 1] === '~'))) continue;
    const close = rest.indexOf(d, d.length);
    if (close <= d.length) continue;
    const inner = rest.slice(d.length, close);
    if (inner.includes('\n') || /^\s|\s$/.test(inner)) continue;
    // 数学公式由 KaTeX 后置渲染，定界符内不得包裹 TeX 片段
    if (/[$\\{}]/.test(inner)) continue;
    if (!silent) {
      state.push(tag + '_open', tag, 1);
      const oldPos = state.pos;
      const oldMax = state.posMax;
      state.pos += d.length;
      state.posMax = oldPos + close;
      state.md.inline.tokenize(state);
      state.pos = oldPos;
      state.posMax = oldMax;
      state.push(tag + '_close', tag, -1);
    }
    state.pos += close + d.length;
    return true;
  }
  return false;
});

md.block.ruler.before('paragraph', 'toc_inline', (state, startLine, endLine, silent) => {
  const pos = state.bMarks[startLine] + state.tShift[startLine];
  const line = state.src.slice(pos, state.eMarks[startLine]);
  if (!/^\[toc\]$/i.test(line.trim())) return false;
  if (silent) return true;
  const tok = state.push('toc_inline', 'nav', 0);
  tok.map = [startLine, startLine + 1];
  tok.meta = { src: line.trim() };
  state.line = startLine + 1;
  return true;
}, { alt: ['paragraph', 'reference', 'blockquote', 'list'] });
md.renderer.rules.toc_inline = (tokens, i) => `<nav class="toc-inline" data-toc-src="${tokens[i].meta.src}"></nav>`;

md.block.ruler.before('hr', 'yaml_frontmatter', (state, startLine, endLine, silent) => {
  if (startLine !== 0) return false;
  const firstPos = state.bMarks[startLine] + state.tShift[startLine];
  if (state.src.slice(firstPos, state.eMarks[startLine]).trim() !== '---') return false;
  let close = -1;
  for (let i = startLine + 1; i < endLine; i++) {
    const pos = state.bMarks[i] + state.tShift[i];
    if (/^(---|\.\.\.)\s*$/.test(state.src.slice(pos, state.eMarks[i]))) { close = i; break; }
  }
  if (close < 0) return false;
  if (silent) return true;
  const tok = state.push('yaml_frontmatter', 'div', 0);
  tok.map = [startLine, close + 1];
  tok.content = state.src.split('\n').slice(startLine, close + 1).join('\n');
  state.line = close + 1;
  return true;
});
md.renderer.rules.yaml_frontmatter = (tokens, i) =>
  `<div class="yaml-frontmatter" contenteditable="false"><div class="yaml-label">YAML</div><pre>${md.utils.escapeHtml(tokens[i].content)}</pre></div>`;

md.block.ruler.before('paragraph', 'table_config', (state, startLine, endLine, silent) => {
  const pos = state.bMarks[startLine] + state.tShift[startLine];
  const line = state.src.slice(pos, state.eMarks[startLine]);
  const m = /^\{:table\s+(\{.*\})\s*\}$/.exec(line);
  if (!m) return false;
  let cfg = null;
  try { cfg = JSON.parse(m[1]); } catch { return false; }
  if (silent) return true;
  const tok = state.push('table_config', '', 0);
  tok.map = [startLine, startLine + 1];
  tok.meta = cfg;
  tok.hidden = true;
  state.line = startLine + 1;
  return true;
}, { alt: ['paragraph', 'reference', 'blockquote', 'list'] });

md.core.ruler.push('table_cfg_attach', (state) => {
  const toks = state.tokens;
  for (let i = 0; i < toks.length; i++) {
    if (toks[i].type !== 'table_config') continue;
    let close = i - 1;
    while (close >= 0 && toks[close].type !== 'table_close') {
      if (toks[close].level === 0) { close = -1; break; }
      close--;
    }
    if (close < 0) continue;
    let open = close - 1;
    while (open >= 0 && toks[open].type !== 'table_open') open--;
    if (open >= 0) toks[open].meta = Object.assign({}, toks[open].meta, { cfg: toks[i].meta });
  }
});

function tableCfgAt(tokens, i) {
  for (let j = i; j >= 0; j--) {
    if (tokens[j].type === 'table_open') return (tokens[j].meta && tokens[j].meta.cfg) || null;
    if (tokens[j].type === 'table_close') return null;
  }
  return null;
}
function cellIndexAt(tokens, i) {
  let n = 0;
  for (let j = i - 1; j >= 0; j--) {
    const t = tokens[j].type;
    if (t === 'tr_open') break;
    if (t === 'th_open' || t === 'td_open') n++;
  }
  return n;
}
function rowIndexAt(tokens, i) {
  let n = 0;
  for (let j = i - 1; j >= 0; j--) {
    if (tokens[j].type === 'tr_open') n++;
    if (tokens[j].type === 'table_open') break;
  }
  return n - 1;
}
md.renderer.rules.table_open = (tokens, i, opts, env, self) => {
  const cfg = tableCfgAt(tokens, i);
  if (cfg && cfg.cols && cfg.cols.some((c) => c && c.w)) {
    tokens[i].attrSet('style', 'table-layout:fixed;width:100%');
  }
  return self.renderToken(tokens, i, opts);
};
md.renderer.rules.th_open = (tokens, i, opts, env, self) => cellStyle(tokens, i, opts, self);
md.renderer.rules.td_open = (tokens, i, opts, env, self) => cellStyle(tokens, i, opts, self);
function cellStyle(tokens, i, opts, self) {
  const cfg = tableCfgAt(tokens, i);
  if (cfg && cfg.cols) {
    const c = cfg.cols[cellIndexAt(tokens, i)];
    if (c) {
      const styles = [];
      const existing = tokens[i].attrGet('style');
      if (existing) styles.push(existing);
      if (c.w) styles.push('width:' + c.w + 'px');
      if (c.align) styles.push('text-align:' + c.align);
      if (styles.length) tokens[i].attrSet('style', styles.join(';'));
    }
  }
  return self.renderToken(tokens, i, opts);
}
md.renderer.rules.tr_open = (tokens, i, opts, env, self) => {
  const cfg = tableCfgAt(tokens, i);
  if (cfg && cfg.rows) {
    const r = cfg.rows[rowIndexAt(tokens, i)];
    if (r && r.h) tokens[i].attrSet('style', 'height:' + r.h + 'px');
  }
  return self.renderToken(tokens, i, opts);
};

const $ = (sel) => document.querySelector(sel);
const api = window.api;
const BATCH_MODE = new URLSearchParams(location.search).has('batch');
const contentEl = $('#content');
const scrollEl = $('#scroll');
const welcomeEl = $('#welcome');
const tocEl = $('#toc');
const searchBar = $('#search-bar');
const searchInput = $('#search-input');
const searchCount = $('#search-count');
const lightbox = $('#lightbox');
const dropOverlay = $('#drop-overlay');
const editorWrap = $('#editor-wrap');
const editor = $('#editor');

const state = {
  path: null, dir: null, name: null,
  theme: 'light', font: 'sans', zoom: 0, sidebar: true, sidebarWidth: DEFAULT_SIDEBAR_W,
  edit: false, raw: '', lastSave: null, wide: false, renderChain: Promise.resolve(), gaps: [], pendingMutation: false,
  editing: null, blocks: [],
  headings: [], mermaidBlocks: [],
  focusMode: false, typewriterMode: false, focusBlk: null, twBlk: null, externalNoticeAt: 0,
  typography: { size: 17, lineHeight: 1.8, paraSpace: 1 },
  favorites: [],
  exportPresets: {
    pdf: { pageSize: 'A4', margin: 0.7, theme: 'light' },
    image: { format: 'png', width: 0, quality: 0.92 },
    html: { imageStrategy: 'embed' },
  },
};

const navHistory = [];
let navIndex = -1;

let mermaidSeq = 0;
let searchOpen = false;
let searchTimer = null;
let renderTimer = null;
let saveTimer = null;
let toastTimer = null;
let exporting = false;
let imaging = false;
let dragDepth = 0;

/* ---------- Markdown 渲染 ---------- */

function renderMarkdown(text, opts) {
  const p = doRender(text, opts);
  state.renderChain = p;
  return p;
}

async function doRender(text, { preserve = false } = {}) {
  if (state.editing) {
    const ed = state.editing;
    state.editing = null;
    cleanupEditingDom(ed);
  }
  state.raw = text;
  const max = scrollEl.scrollHeight - scrollEl.clientHeight;
  const ratio = preserve && max > 0 ? scrollEl.scrollTop / max : 0;

  contentEl.innerHTML = text.trim() ? md.render(text) : '<p class="empty-note">' + md.utils.escapeHtml(t('emptyFile')) + '</p>';
  fixImages();
  wrapTables();
  enhanceCodeBlocks();
  renderMath();
  tagBlocks();
  await renderMermaidBlocks();
  buildToc();
  fillInlineToc();
  tagBlocks();
  applyDirection(state.directionMode || 'auto');
  updateStats();

  if (preserve) {
    syncLock = true;
    requestAnimationFrame(() => {
      scrollEl.scrollTop = ratio * (scrollEl.scrollHeight - scrollEl.clientHeight);
      updateActiveHeading();
      updateProgress();
      requestAnimationFrame(() => {
        syncLock = false;
        if (state.edit) syncScroll(editor, scrollEl);
        if (state.typewriterMode) { state.twBlk = null; typewriterScroll(); }
      });
    });
  } else {
    scrollEl.scrollTop = 0;
    updateActiveHeading();
    updateProgress();
    if (state.typewriterMode) { state.twBlk = null; typewriterScroll(); }
  }
  if (searchOpen && searchInput.value) runFind({});
  state.focusBlk = null;
  state.twBlk = null;
  updateFocusBlock();
  api.renderDone({ hasFile: true });
}

let imageResizeDrag = null;
function bindImageResizeTools() {
  contentEl.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('.img-resize-handle');
    if (!handle || state.edit) return;
    const img = handle.parentElement.querySelector('img');
    if (!img) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = img.getBoundingClientRect();
    imageResizeDrag = {
      img,
      x: e.clientX,
      y: e.clientY,
      w: rect.width || img.naturalWidth || 640,
      h: rect.height || img.naturalHeight || 360,
    };
    img.classList.add('resizing');
  });
  window.addEventListener('pointermove', (e) => {
    if (!imageResizeDrag) return;
    const { img, x, y, w, h } = imageResizeDrag;
    const width = Math.max(80, Math.min(2000, w + e.clientX - x));
    const height = Math.max(45, Math.min(2000, width * h / Math.max(1, w)));
    img.style.width = width + 'px';
    img.style.height = height + 'px';
  });
  window.addEventListener('pointerup', () => {
    if (!imageResizeDrag) return;
    const { img } = imageResizeDrag;
    const width = Math.round(parseFloat(img.style.width) || img.naturalWidth || 640);
    const height = Math.round(parseFloat(img.style.height) || img.naturalHeight || 360);
    img.dataset.width = String(width);
    img.dataset.height = String(height);
    img.setAttribute('width', String(width));
    img.setAttribute('height', String(height));
    img.style.width = '';
    img.style.height = '';
    img.classList.remove('resizing');
    imageResizeDrag = null;
    commitLive();
  });
}

function fixImages() {
  for (const img of contentEl.querySelectorAll('img')) {
    if (img.classList.contains('emoji')) continue;
    const src = img.getAttribute('src') || '';
    if (!/^(https?:|data:|file:)/i.test(src) && state.dir) {
      let decoded = src;
      try { decoded = decodeURIComponent(src); } catch {}
      img.dataset.origSrc = src;
      img.src = api.toFileURL(api.resolvePath(state.dir, decoded));
    }
    img.addEventListener('error', () => {
      const note = document.createElement('span');
      note.className = 'img-broken';
      note.textContent = `图片加载失败：${img.getAttribute('alt') || src}`;
      const wrap = img.parentElement;
      img.replaceWith(note);
      if (wrap && wrap.classList.contains('img-resize-wrap')) wrap.remove();
    }, { once: true });
    if (!img.parentElement.classList.contains('img-resize-wrap')) {
      const wrap = document.createElement('span');
      wrap.className = 'img-resize-wrap';
      wrap.contentEditable = 'false';
      img.replaceWith(wrap);
      wrap.append(img);
      const handle = document.createElement('button');
      handle.type = 'button';
      handle.className = 'img-resize-handle';
      handle.title = '拖拽调整图片大小';
      handle.textContent = '◢';
      handle.addEventListener('mousedown', (e) => e.stopPropagation());
      handle.addEventListener('click', (e) => e.stopPropagation());
      wrap.append(handle);
    }
    img.draggable = true;
    img.title = '点击配置图片 · 拖拽移动位置 · 右下角拖拽缩放';
  }
}

function wrapTables() {
  for (const table of contentEl.querySelectorAll('table')) {
    if (table.parentElement.classList.contains('table-wrap')) continue;
    const wrap = document.createElement('div');
    wrap.className = 'table-wrap';
    if (table.hasAttribute('data-mv-html')) wrap.dataset.mvRawTable = '1';
    table.replaceWith(wrap);
    wrap.append(table);
  }
}

function enhanceCodeBlocks() {
  for (const code of contentEl.querySelectorAll('pre > code')) {
    const langClass = [...code.classList].find((c) => c.startsWith('language-'));
    const lang = langClass ? langClass.slice(9) : '';
    if (lang === 'mermaid') continue;
    const raw = code.textContent;
    const highlighted = lang && hljs.getLanguage(lang)
      ? hljs.highlight(raw, { language: lang, ignoreIllegals: true }).value
      : hljs.highlightAuto(raw).value;
    code.innerHTML = highlighted;
    code.classList.add('hljs');

    const pre = code.parentElement;
    const wrap = document.createElement('div');
    wrap.className = 'code-block';
    const head = document.createElement('div');
    head.className = 'code-head';
    const label = document.createElement('span');
    label.className = 'code-lang';
    label.textContent = lang || 'text';
    const btn = document.createElement('button');
    btn.className = 'copy-btn';
    btn.textContent = t('copy');
    btn.addEventListener('click', async () => {
      const ok = await copyText(raw);
      btn.textContent = ok ? t('copied') : t('copyFailed');
      setTimeout(() => { btn.textContent = t('copy'); }, 1500);
    });
    head.append(label, btn);
    pre.replaceWith(wrap);
    wrap.append(head, pre);
  }
}

function renderMath() {
  renderMathInElement(contentEl, {
    delimiters: [
      { left: '$$', right: '$$', display: true },
      { left: '\\[', right: '\\]', display: true },
      { left: '$', right: '$', display: false },
      { left: '\\(', right: '\\)', display: false },
    ],
    throwOnError: false,
    strict: 'ignore',
    ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option'],
  });
}

function mermaidInit(theme) {
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme,
    fontFamily: '"Segoe UI", "Microsoft YaHei", sans-serif',
    flowchart: { useMaxWidth: true },
    sequence: { useMaxWidth: true },
    gantt: { useMaxWidth: true },
  });
}

async function renderOneMermaid(item) {
  const id = 'mmd-' + (++mermaidSeq) + '-' + Date.now();
  try {
    const { svg } = await mermaid.render(id, item.source);
    item.box.innerHTML = svg;
    item.box.classList.remove('mermaid-error');
  } catch (err) {
    document.getElementById(id)?.remove();
    item.box.classList.add('mermaid-error');
    item.box.innerHTML = '';
    const note = document.createElement('div');
    note.className = 'mermaid-error-note';
    note.textContent = '图表渲染失败：' + (err && err.message ? err.message : String(err));
    const pre = document.createElement('pre');
    const code = document.createElement('code');
    code.textContent = item.source;
    pre.append(code);
    item.box.append(note, pre);
  }
}

async function renderMermaidBlocks() {
  state.mermaidBlocks = [];
  const pres = [...contentEl.querySelectorAll('pre > code.language-mermaid')].map((c) => c.parentElement);
  if (!pres.length) return;
  mermaidInit(MERMAID_THEME[state.theme] || 'default');
  for (const pre of pres) {
    const source = pre.textContent.trim();
    const box = document.createElement('div');
    box.className = 'mermaid-block';
    box.dataset.src = '```mermaid\n' + source + '\n```';
    pre.replaceWith(box);
    const item = { source, box };
    state.mermaidBlocks.push(item);
    await renderOneMermaid(item);
  }
}

async function rerenderMermaidForTheme(forcedTheme) {
  if (!state.mermaidBlocks.length) return;
  mermaidInit(forcedTheme || MERMAID_THEME[state.theme] || 'default');
  for (const item of state.mermaidBlocks) await renderOneMermaid(item);
}

/* ---------- 大纲 ---------- */

function buildToc() {
  const hs = [...contentEl.querySelectorAll('h1,h2,h3,h4,h5,h6')];
  const headText = (h) => {
    const c = h.cloneNode(true);
    c.querySelectorAll('button').forEach((b) => b.remove());
    return c.textContent;
  };
  state.headings = hs.map((h) => ({ id: h.id, level: Number(h.tagName[1]), text: headText(h), el: h }));
  tocEl.innerHTML = '';
  if (!hs.length) {
    tocEl.innerHTML = '<div class="toc-empty">（无标题）</div>';
    return;
  }
  const minLevel = Math.min(...state.headings.map((h) => h.level));
  const ul = document.createElement('ul');
  ul.className = 'toc-list';
  for (const h of state.headings) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.className = 'toc-item toc-l' + Math.min(6, h.level - minLevel + 1);
    btn.textContent = h.text;
    btn.title = h.text;
    btn.dataset.target = h.id;
    btn.addEventListener('click', () => scrollToHeading(h.id));
    li.append(btn);
    ul.append(li);
  }
  tocEl.append(ul);
}

function fillInlineToc() {
  for (const nav of contentEl.querySelectorAll('nav.toc-inline')) {
    nav.innerHTML = '';
    if (!state.headings.length) {
      nav.textContent = '（无标题）';
      continue;
    }
    const minLevel = Math.min(...state.headings.map((h) => h.level));
    const ul = document.createElement('ul');
    for (const h of state.headings) {
      const li = document.createElement('li');
      li.className = 'toc-l' + Math.min(6, h.level - minLevel + 1);
      const a = document.createElement('a');
      a.href = '#' + h.id;
      a.textContent = h.text;
      li.append(a);
      ul.append(li);
    }
    nav.append(ul);
  }
}

function scrollToHeading(id) {
  let el = document.getElementById(id);
  if (!el) {
    try { el = document.getElementById(encodeURIComponent(id)); } catch {}
  }
  if (!el) {
    try { el = document.getElementById(decodeURIComponent(id)); } catch {}
  }
  if (!el) return;
  const top = el.getBoundingClientRect().top - scrollEl.getBoundingClientRect().top + scrollEl.scrollTop - 14;
  scrollEl.scrollTo({ top, behavior: 'smooth' });
}

function updateActiveHeading() {
  if (!state.headings.length) return;
  const line = scrollEl.getBoundingClientRect().top + 90;
  let active = state.headings[0];
  for (const h of state.headings) {
    if (h.el.getBoundingClientRect().top <= line) active = h;
    else break;
  }
  for (const btn of tocEl.querySelectorAll('.toc-item')) {
    btn.classList.toggle('active', btn.dataset.target === active.id);
  }
  const activeBtn = tocEl.querySelector('.toc-item.active');
  if (activeBtn) activeBtn.scrollIntoView({ block: 'nearest' });
}

function updateProgress() {
  const max = scrollEl.scrollHeight - scrollEl.clientHeight;
  $('#progress-bar').style.width = (max > 0 ? (scrollEl.scrollTop / max) * 100 : 0) + '%';
}

function updateStats() {
  const clone = contentEl.cloneNode(true);
  clone.querySelectorAll('.mermaid-block, .katex-mathml, button').forEach((n) => n.remove());
  const text = clone.textContent || '';
  const cjkRe = /[㐀-䶿一-鿿豈-﫿]/g;
  const cjk = (text.match(cjkRe) || []).length;
  const latin = (text.replace(cjkRe, ' ').match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || []).length;
  const total = cjk + latin;
  $('#stat-words').textContent = total ? tf('wordsCount', { count: total.toLocaleString() }) : '';
  $('#stat-time').textContent = total ? tf('readingTime', { minutes: Math.max(1, Math.ceil(total / 400)) }) : '';
}

/* ---------- 主题 / 侧栏 / 缩放 ---------- */

function updateThemeTooltip() {
  const names = { light: t('themeNameLight'), dark: t('themeNameDark'), sepia: t('themeNameSepia') };
  const tip = tf('themeTip', { name: names[state.theme] || state.theme });
  $('#btn-theme').title = tip;
  $('#btn-theme').setAttribute('aria-label', tip);
}
function applyTheme(theme, persist) {
  state.theme = theme;
  document.documentElement.dataset.theme = theme;
  updateThemeTooltip();
  if (persist) api.setConfig({ theme });
  rerenderMermaidForTheme();
}

function applyFont(font, persist) {
  state.font = font === 'serif' ? 'serif' : 'sans';
  document.body.dataset.font = state.font;
  if (persist) api.setConfig({ font: state.font });
}

function applyWide(on, persist) {
  if (persist && !state.path) { toast(t('openFirst')); return; }
  state.wide = Boolean(on);
  document.body.classList.toggle('wide', state.wide);
  $('#btn-wide').classList.toggle('active', state.wide);
  $('#btn-wide').setAttribute('aria-pressed', String(state.wide));
  if (persist) api.setConfig({ wide: state.wide });
}

function currentBlockEl() {
  const sel = document.getSelection();
  if (sel.rangeCount && contentEl.contains(sel.anchorNode)) {
    const el = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
    const blk = el && el.closest('[data-blk]');
    if (blk && contentEl.contains(blk)) return blk;
  }
  return null;
}

function updateFocusBlock() {
  if (!state.focusMode) return;
  const blk = currentBlockEl();
  if (blk === state.focusBlk) return;
  if (state.focusBlk) state.focusBlk.classList.remove('is-focus');
  state.focusBlk = blk;
  if (blk) blk.classList.add('is-focus');
  contentEl.classList.toggle('has-focus', !!blk);
}

function applyFocusMode(on, persist) {
  state.focusMode = Boolean(on);
  document.body.classList.toggle('focus-mode', state.focusMode);
  if (!state.focusMode) {
    if (state.focusBlk) state.focusBlk.classList.remove('is-focus');
    state.focusBlk = null;
    contentEl.classList.remove('has-focus');
  } else {
    updateFocusBlock();
  }
  if (persist) api.setConfig({ focusMode: state.focusMode });
}

function typewriterScroll() {
  if (!state.typewriterMode || state.edit) return;
  const blk = currentBlockEl();
  if (!blk || blk === state.twBlk) return;
  state.twBlk = blk;
  const rect = blk.getBoundingClientRect();
  const sc = scrollEl.getBoundingClientRect();
  const target = scrollEl.scrollTop + (rect.top - sc.top) - (sc.height - rect.height) / 2;
  scrollEl.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
}

function applyTypewriter(on, persist) {
  state.typewriterMode = Boolean(on);
  document.body.classList.toggle('typewriter-mode', state.typewriterMode);
  state.twBlk = null;
  if (state.typewriterMode) typewriterScroll();
  if (persist) api.setConfig({ typewriterMode: state.typewriterMode });
}

/* ---------- 检查更新 ---------- */

let updateModal = null;
let historyModal = null;
let integrationModal = null;
let exportModal = null;
let batchExporting = false;
function syncInert() {
  $('#app').inert = !!document.querySelector('.link-modal:not([hidden])');
}
function topModalCard() {
  if (updateModal) return updateModal.querySelector('.link-card');
  if (historyModal) return historyModal.querySelector('.link-card');
  if (integrationModal) return integrationModal.querySelector('.link-card');
  if (exportModal) return exportModal.querySelector('.link-card');
  if (colorPanel) return colorPanel.querySelector('.link-card');
  if (linkModal) return linkModal.querySelector('.link-card');
  const typo = $('#typo-modal');
  if (!typo.hidden) return typo.querySelector('.link-card');
  return null;
}
function closeTopModal() {
  if (updateModal) { closeUpdateModal(); return true; }
  if (historyModal) { closeHistoryModal(); return true; }
  if (integrationModal) { closeIntegrationModal(); return true; }
  if (exportModal) { closeExportSettings(); return true; }
  if (colorPanel) { closeColorPanel(); return true; }
  if (linkModal) { (linkModal._cancel || closeLinkModal)(); return true; }
  const typo = $('#typo-modal');
  if (!typo.hidden) { typo.hidden = true; syncInert(); return true; }
  return false;
}
function closeUpdateModal() {
  if (updateModal) { updateModal.remove(); updateModal = null; }
  syncInert();
}
function closeHistoryModal() {
  if (historyModal) { historyModal.remove(); historyModal = null; }
  syncInert();
}
function closeIntegrationModal() {
  if (integrationModal) { integrationModal.remove(); integrationModal = null; }
  syncInert();
}
async function openIntegrationSettings() {
  closeIntegrationModal();
  const cfg = await api.getConfig();
  const wrap = document.createElement('div');
  wrap.className = 'link-modal integration-modal';
  const card = document.createElement('div');
  card.className = 'link-card';
  const title = document.createElement('h3');
  title.textContent = t('integrationSettingsTitle');
  const l1 = document.createElement('label');
  l1.textContent = t('pandocPath');
  const p1 = document.createElement('input');
  p1.id = 'pandoc-path-input';
  p1.value = cfg.pandocPath || '';
  p1.placeholder = 'pandoc';
  const l2 = document.createElement('label');
  l2.textContent = t('uploadCommand');
  const p2 = document.createElement('input');
  p2.id = 'upload-command-input';
  p2.value = cfg.imageUploadCommand || '';
  p2.placeholder = 'piclist upload {file}';
  const status = document.createElement('div');
  status.className = 'tree-hint';
  const st = await api.pandocStatus();
  status.textContent = st && st.available ? (st.version || 'Pandoc') : t('pandocUnavailable');
  const btns = document.createElement('div');
  btns.className = 'link-btns';
  const close = document.createElement('button');
  close.textContent = t('closePlain');
  close.addEventListener('click', closeIntegrationModal);
  const save = document.createElement('button');
  save.textContent = t('apply');
  save.className = 'primary';
  save.addEventListener('click', async () => {
    await api.setConfig({ pandocPath: p1.value.trim(), imageUploadCommand: p2.value.trim() });
    const next = await api.pandocStatus();
    status.textContent = next && next.available ? (next.version || 'Pandoc') : t('pandocUnavailable');
    toast(t('settingsSaved'));
  });
  btns.append(close, save);
  card.append(title, l1, p1, l2, p2, status, btns);
  wrap.append(card);
  wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) closeIntegrationModal(); });
  document.body.append(wrap);
  integrationModal = wrap;
  syncInert();
  p1.focus();
}
function openExportSettings() {
  if (!state.path) { toast(t('openFirst')); return; }
  closeExportSettings();
  exportModal = $('#export-modal');
  const pdf = state.exportPresets.pdf;
  const image = state.exportPresets.image;
  const html = state.exportPresets.html;
  $('#export-pdf-size').value = pdf.pageSize === 'Letter' ? 'Letter' : 'A4';
  $('#export-pdf-margin').value = String(pdf.margin);
  $('#export-pdf-theme').value = pdf.theme === 'current' ? 'current' : 'light';
  $('#export-image-format').value = image.format === 'jpeg' ? 'jpeg' : 'png';
  $('#export-image-width').value = String(image.width || 0);
  $('#export-image-quality').value = String(image.quality || 0.92);
  $('#export-html-strategy').value = ['embed', 'relative', 'copy'].includes(html.imageStrategy) ? html.imageStrategy : 'embed';
  exportModal.hidden = false;
  $('#batch-progress').hidden = true;
  syncInert();
  $('#export-pdf-size').focus();
}

function closeExportSettings() {
  if (exportModal) exportModal.hidden = true;
  exportModal = null;
  syncInert();
}

async function saveExportSettings() {
  const presets = {
    pdf: {
      pageSize: $('#export-pdf-size').value === 'Letter' ? 'Letter' : 'A4',
      margin: Math.max(0, Math.min(2, Number($('#export-pdf-margin').value) || 0)),
      theme: $('#export-pdf-theme').value === 'current' ? 'current' : 'light',
    },
    image: {
      format: $('#export-image-format').value === 'jpeg' ? 'jpeg' : 'png',
      width: Math.max(0, Math.min(4096, Number($('#export-image-width').value) || 0)),
      quality: Math.max(0.1, Math.min(1, Number($('#export-image-quality').value) || 0.92)),
    },
    html: { imageStrategy: $('#export-html-strategy').value },
  };
  await api.setConfig({ exportPresets: presets });
  state.exportPresets = presets;
  closeExportSettings();
  toast(t('settingsSaved'));
}

async function startBatchExport() {
  if (!state.path) { toast(t('openFirst')); return; }
  if (batchExporting) return;
  batchExporting = true;
  const button = $('#batch-export-start');
  const progress = $('#batch-progress');
  button.disabled = true;
  progress.hidden = false;
  progress.textContent = t('batchPreparing');
  try {
    const format = $('#batch-export-format').value === 'html' ? 'html' : 'pdf';
    const result = await api.batchExport(state.dir, format);
    if (result?.canceled) progress.textContent = t('batchCanceled');
    else if (result?.error) progress.textContent = t('batchFailedPrefix') + tUiText(result.error);
    else progress.textContent = tf('batchComplete', { count: result?.files?.length || 0, failed: result?.failed?.length || 0 });
  } catch (err) {
    progress.textContent = t('batchFailedPrefix') + (err?.message || String(err));
  } finally {
    batchExporting = false;
    button.disabled = false;
  }
}

async function openHistoryDialog() {
  if (!state.path) { toast(t('openFirst')); return; }
  closeHistoryModal();
  const items = await api.historyList(state.path);
  const wrap = document.createElement('div');
  wrap.className = 'link-modal history-modal';
  const card = document.createElement('div');
  card.className = 'link-card history-card';
  const title = document.createElement('h3');
  title.textContent = t('historyTitle');
  const list = document.createElement('div');
  list.className = 'history-list';
  if (!items.length) {
    const hint = document.createElement('div');
    hint.className = 'tree-hint';
    hint.textContent = t('noHistory');
    list.append(hint);
  }
  for (const item of items) {
    const row = document.createElement('div');
    row.className = 'history-row';
    const meta = document.createElement('div');
    meta.className = 'history-meta';
    meta.textContent = `${new Date(item.time).toLocaleString()} · ${Math.max(1, Math.ceil(item.size / 1024))} KB`;
    const preview = document.createElement('pre');
    preview.className = 'history-preview';
    preview.textContent = item.preview || '';
    const restore = document.createElement('button');
    restore.textContent = t('restore');
    restore.addEventListener('click', async () => {
      const res = await api.historyRestore(state.path, item.id);
      if (res && res.saved) { closeHistoryModal(); toast(t('historyRestored')); }
      else toast(t('saveFailed'));
    });
    row.append(meta, preview, restore);
    list.append(row);
  }
  const close = document.createElement('button');
  close.textContent = t('closePlain');
  close.addEventListener('click', closeHistoryModal);
  card.append(title, list, close);
  wrap.append(card);
  wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) closeHistoryModal(); });
  document.body.append(wrap);
  historyModal = wrap;
  syncInert();
  close.focus();
}

async function checkUpdate() {
  toast(t('checkingUpdate'));
  const res = await api.checkUpdate();
  if (!res || res.error) { toast(t('updateFailedPrefix') + (res && res.error ? tUiText(res.error) : t('networkUnavailable'))); return; }
  if (!res.newer) { toast(t('latestVersionPrefix') + res.current); return; }
  closeUpdateModal();
  const wrap = document.createElement('div');
  wrap.className = 'link-modal';
  const card = document.createElement('div');
  card.className = 'link-card';
  const title = document.createElement('h3');
  title.textContent = t('newVersion');
  const info = document.createElement('div');
  info.className = 'update-info';
  info.textContent = `${t('currentPrefix')}${res.current} → ${t('latestPrefix')}${res.latestDisplay}`;
  const btns = document.createElement('div');
  btns.className = 'link-btns';
  const cancel = document.createElement('button');
  cancel.textContent = t('later');
  const dl = document.createElement('button');
  dl.textContent = t('downloadUpdate');
  dl.className = 'primary';
  dl.addEventListener('click', () => { api.openExternal(res.url); closeUpdateModal(); });
  cancel.addEventListener('click', closeUpdateModal);
  btns.append(cancel, dl);
  card.append(title, info, btns);
  wrap.append(card);
  wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) closeUpdateModal(); });
  card.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeUpdateModal(); });
  document.body.append(wrap);
  updateModal = wrap;
  syncInert();
  dl.focus();
}

/* ---------- 字体与排版 ---------- */

const TYPO_DEFAULT = { size: 17, lineHeight: 1.8, paraSpace: 1 };

function applyTypography(t, persist) {
  state.typography = { ...TYPO_DEFAULT, ...(t || {}) };
  const rs = document.documentElement.style;
  rs.setProperty('--doc-font-size', state.typography.size + 'px');
  rs.setProperty('--doc-line-height', String(state.typography.lineHeight));
  rs.setProperty('--doc-para-space', String(state.typography.paraSpace));
  if (persist) api.setConfig({ typography: state.typography });
}

function syncTypoSliders() {
  const t = state.typography;
  $('#typo-size').value = t.size;
  $('#typo-lh').value = t.lineHeight;
  $('#typo-ps').value = t.paraSpace;
  $('#typo-size-val').textContent = t.size + 'px';
  $('#typo-lh-val').textContent = t.lineHeight.toFixed(2);
  $('#typo-ps-val').textContent = t.paraSpace.toFixed(1);
}

function openTypoPanel() {
  syncTypoSliders();
  $('#typo-modal').hidden = false;
  syncInert();
  $('#typo-size').focus();
}

function bindTypo() {
  const modal = $('#typo-modal');
  const read = () => ({
    size: Number($('#typo-size').value),
    lineHeight: Number($('#typo-lh').value),
    paraSpace: Number($('#typo-ps').value),
  });
  for (const id of ['typo-size', 'typo-lh', 'typo-ps']) {
    $('#' + id).addEventListener('input', () => {
      applyTypography(read(), true);
      syncTypoSliders();
    });
  }
  $('#typo-reset').addEventListener('click', () => {
    applyTypography({ ...TYPO_DEFAULT }, true);
    syncTypoSliders();
  });
  $('#typo-close').addEventListener('click', () => { modal.hidden = true; syncInert(); });
  modal.addEventListener('mousedown', (e) => { if (e.target === modal) { modal.hidden = true; syncInert(); } });
  modal.addEventListener('keydown', (e) => { if (e.key === 'Escape') { modal.hidden = true; syncInert(); } });
}

function applySidebar(show, persist) {
  if (persist && !state.path) { toast(t('openFirst')); return; }
  state.sidebar = show;
  document.body.classList.toggle('sidebar-hidden', !show);
  $('#sidebar').inert = !show;
  if (persist) api.setConfig({ sidebar: show });
}

function applySidebarWidth(w, persist = false) {
  const width = Math.min(480, Math.max(180, Math.round(Number(w) || DEFAULT_SIDEBAR_W)));
  state.sidebarWidth = width;
  document.documentElement.style.setProperty('--sidebar-w', width + 'px');
  if (persist) api.setConfig({ sidebarWidth: width });
}

function bindSidebarResizer() {
  const rz = $('#sidebar-resizer');
  if (!rz) return;
  let startX = 0, startW = DEFAULT_SIDEBAR_W;
  rz.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !state.path || !state.sidebar) return;
    e.preventDefault();
    startX = e.clientX;
    startW = state.sidebarWidth || DEFAULT_SIDEBAR_W;
    document.body.classList.add('resizing-sidebar');
    const move = (ev) => applySidebarWidth(startW + ev.clientX - startX, false);
    const up = () => {
      document.body.classList.remove('resizing-sidebar');
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      applySidebarWidth(state.sidebarWidth, true);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  });
  rz.addEventListener('dblclick', () => applySidebarWidth(DEFAULT_SIDEBAR_W, true));
  rz.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    applySidebarWidth((state.sidebarWidth || DEFAULT_SIDEBAR_W) + (e.key === 'ArrowLeft' ? -16 : 16), true);
  });
}

function applySpellcheck(on) {
  state.spellcheck = Boolean(on);
  contentEl.spellcheck = state.spellcheck;
  editor.spellcheck = state.spellcheck;
}

/* ---------- 侧栏文件树 ---------- */

const fileTreeEl = $('#file-tree');
const articleListEl = $('#article-list');
const globalSearchPanel = $('#global-search-panel');
const globalSearchInput = $('#global-search-input');
const globalSearchResults = $('#global-search-results');
let sidebarTab = 'toc';
let treeRoot = null;
let treeSeq = 0;
let articleSeq = 0;
let globalSearchSeq = 0;
let globalSearchTimer = null;
let activeGlobalSearchId = 0;

function setSidebarTab(tab, persist = true) {
  sidebarTab = tab;
  $('#tab-toc').classList.toggle('active', tab === 'toc');
  $('#tab-files').classList.toggle('active', tab === 'files');
  $('#tab-articles').classList.toggle('active', tab === 'articles');
  $('#tab-search').classList.toggle('active', tab === 'search');
  tocEl.hidden = tab !== 'toc';
  $('#favorite-panel').hidden = tab !== 'files';
  fileTreeEl.hidden = tab !== 'files';
  articleListEl.hidden = tab !== 'articles';
  globalSearchPanel.hidden = tab !== 'search';
  if (tab === 'files') renderTreeRoot();
  else if (tab === 'articles') renderArticlesRoot();
  else if (tab === 'search') globalSearchInput.focus();
  if (persist) api.setConfig({ sidebarTab: tab });
}

async function renderTreeRoot() {
  const seq = ++treeSeq;
  fileTreeEl.innerHTML = '';
  treeRoot = state.dir;
  if (!state.dir) {
    const hint = document.createElement('div');
    hint.className = 'tree-hint';
    hint.textContent = '打开文件后显示其所在目录';
    fileTreeEl.append(hint);
    return;
  }
  const head = document.createElement('div');
  head.className = 'tree-root';
  head.textContent = api.basename(state.dir) || state.dir;
  head.title = state.dir;
  fileTreeEl.append(head);
  const loading = document.createElement('div');
  loading.className = 'tree-hint';
  loading.textContent = '加载中…';
  fileTreeEl.append(loading);
  try {
    const list = await buildTreeList(state.dir, 0);
    if (seq !== treeSeq) return;
    loading.remove();
    fileTreeEl.append(list);
  } catch {
    loading.remove();
    const err = document.createElement('div');
    err.className = 'tree-hint';
    err.textContent = '目录读取失败 ';
    const retry = document.createElement('button');
    retry.className = 'link-btn';
    retry.textContent = '重试';
    retry.addEventListener('click', renderTreeRoot);
    err.append(retry);
    fileTreeEl.append(err);
  }
}

async function buildTreeList(dir, depth) {
  const box = document.createElement('div');
  box.className = 'tree-list';
  box.setAttribute('role', 'group');
  const { dirs, files } = await api.readDir(dir);
  for (const name of dirs) {
    const row = document.createElement('div');
    row.className = 'tree-row tree-dir';
    row.style.paddingLeft = 8 + depth * 14 + 'px';
    row.setAttribute('role', 'treeitem');
    row.setAttribute('aria-expanded', 'false');
    row.tabIndex = 0;
    const arrow = document.createElement('span');
    arrow.className = 'tree-arrow';
    arrow.textContent = '▶';
    const label = document.createElement('span');
    label.className = 'tree-name';
    label.textContent = name;
    row.append(arrow, label);
    let childBox = null;
    let open = false;
    row.addEventListener('click', async () => {
      open = !open;
      row.setAttribute('aria-expanded', String(open));
      arrow.textContent = open ? '▼' : '▶';
      if (open && !childBox) {
        childBox = await buildTreeList(api.resolvePath(dir, name), depth + 1);
        if (row.isConnected) row.after(childBox);
      } else if (childBox) {
        childBox.hidden = !open;
      }
    });
    box.append(row);
  }
  for (const name of files) {
    const full = api.resolvePath(dir, name);
    const row = document.createElement('div');
    row.className = 'tree-row tree-file';
    row.style.paddingLeft = 8 + depth * 14 + 15 + 'px';
    row.title = full;
    row.setAttribute('role', 'treeitem');
    row.tabIndex = 0;
    const label = document.createElement('span');
    label.className = 'tree-name';
    label.textContent = name;
    row.append(label);
    row.classList.toggle('active', full === state.path);
    row.addEventListener('click', () => api.openPath(full));
    box.append(row);
  }
  if (!dirs.length && !files.length) {
    const empty = document.createElement('div');
    empty.className = 'tree-hint';
    empty.style.paddingLeft = 8 + depth * 14 + 'px';
    empty.textContent = '（空目录）';
    box.append(empty);
  }
  return box;
}

function refreshTreeActive() {
  if (sidebarTab === 'articles') { renderArticlesRoot(); return; }
  if (sidebarTab !== 'files') return;
  if (state.dir !== treeRoot) { renderTreeRoot(); return; }
  fileTreeEl.querySelectorAll('.tree-file').forEach((row) => {
    row.classList.toggle('active', row.title === state.path);
  });
}

async function renderArticlesRoot() {
  const seq = ++articleSeq;
  articleListEl.innerHTML = '';
  if (!state.dir) {
    articleListEl.innerHTML = '<div class="tree-hint">打开文件后显示当前目录文章</div>';
    return;
  }
  const loading = document.createElement('div');
  loading.className = 'tree-hint';
  loading.textContent = '加载中…';
  articleListEl.append(loading);
  try {
    const items = await api.articles(state.dir);
    if (seq !== articleSeq) return;
    loading.remove();
    if (!items.length) {
      articleListEl.innerHTML = '<div class="tree-hint">（当前目录无 Markdown 文件）</div>';
      return;
    }
    for (const item of items) {
      const row = document.createElement('button');
      row.className = 'article-row';
      row.dataset.path = item.path;
      row.title = item.path;
      const name = document.createElement('span');
      name.className = 'article-name';
      name.textContent = item.name;
      const meta = document.createElement('span');
      meta.className = 'article-meta';
      meta.textContent = new Date(item.mtime).toLocaleDateString('zh-CN');
      row.append(name, meta);
      row.classList.toggle('active', item.path === state.path);
      row.addEventListener('click', () => api.openPath(item.path));
      articleListEl.append(row);
    }
  } catch {
    loading.remove();
    articleListEl.innerHTML = '<div class="tree-hint">文章列表读取失败</div>';
  }
}

function globalSearchHint(text) {
  globalSearchResults.innerHTML = '';
  const hint = document.createElement('div');
  hint.className = 'tree-hint';
  hint.textContent = text;
  globalSearchResults.append(hint);
}

async function runGlobalSearch() {
  if (activeGlobalSearchId) api.cancelSearch(activeGlobalSearchId);
  const query = globalSearchInput.value.trim();
  const seq = ++globalSearchSeq;
  globalSearchResults.innerHTML = '';
  if (query.length < 2) { globalSearchHint(t('searchHint')); return; }
  if (!state.path) { globalSearchHint(t('openFirst')); return; }
  const scope = $('#global-search-scope').value === 'document' ? 'document' : 'folder';
  const loading = document.createElement('div');
  loading.className = 'tree-hint';
  loading.textContent = t('searching');
  globalSearchResults.append(loading);
  const id = ++activeGlobalSearchId;
  try {
    const items = await api.searchFiles(state.dir, query, { scope, file: state.path, id });
    if (seq !== globalSearchSeq) return;
    loading.remove();
    if (!items.length) { globalSearchHint(t('noResults')); return; }
    const groups = new Map();
    for (const item of items) {
      if (!groups.has(item.path)) groups.set(item.path, []);
      groups.get(item.path).push(item);
    }
    for (const [file, matches] of groups) {
      const group = document.createElement('div');
      group.className = 'search-group';
      const title = document.createElement('div');
      title.className = 'search-group-title';
      title.textContent = matches[0].name;
      title.title = file;
      group.append(title);
      for (const item of matches) {
        const row = document.createElement('button');
        row.className = 'search-result';
        row.dataset.path = item.path;
        row.dataset.line = String(item.line || 0);
        row.dataset.kind = item.kind || 'content';
        const head = document.createElement('span');
        head.className = 'search-result-head';
        head.textContent = item.kind === 'filename' ? item.name : `${item.name}:${item.line}`;
        const preview = document.createElement('span');
        preview.className = 'search-result-preview';
        preview.textContent = item.kind === 'filename' ? t('filenameMatch') : item.preview;
        row.append(head, preview);
        row.addEventListener('click', () => {
          if (item.path === state.path) {
            if (item.line) jumpToLine(item.line);
          } else {
            openDocument(item.path, { line: item.line });
          }
        });
        group.append(row);
      }
      globalSearchResults.append(group);
    }
  } catch {
    if (seq !== globalSearchSeq) return;
    loading.remove();
    globalSearchHint(t('searchFailed'));
  }
}

function bindGlobalSearch() {
  globalSearchInput.addEventListener('input', () => {
    if (activeGlobalSearchId) api.cancelSearch(activeGlobalSearchId);
    clearTimeout(globalSearchTimer);
    globalSearchTimer = setTimeout(runGlobalSearch, 250);
  });
  $('#global-search-scope').addEventListener('change', runGlobalSearch);
  globalSearchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { globalSearchInput.value = ''; runGlobalSearch(); }
  });
}

fileTreeEl.addEventListener('keydown', (e) => {
  const row = e.target.closest('.tree-row');
  if (!row) return;
  const rows = [...fileTreeEl.querySelectorAll('.tree-row')].filter((r) => r.offsetParent !== null);
  const i = rows.indexOf(row);
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); row.click(); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); (rows[i + 1] || rows[0]).focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); (rows[i - 1] || rows[rows.length - 1]).focus(); }
  else if (e.key === 'ArrowRight' && row.classList.contains('tree-dir') && row.getAttribute('aria-expanded') === 'false') { e.preventDefault(); row.click(); }
  else if (e.key === 'ArrowLeft' && row.classList.contains('tree-dir') && row.getAttribute('aria-expanded') === 'true') { e.preventDefault(); row.click(); }
});

function updateZoomLabel() {
  $('#zoom-level').textContent = Math.round(100 * Math.pow(1.2, state.zoom)) + '%';
}

const ZOOM_STEPS = [50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200];
function zoomBy(delta) {
  const cur = 100 * Math.pow(1.2, state.zoom);
  let next;
  if (delta > 0) next = ZOOM_STEPS.find((p) => p > cur + 1) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1];
  else next = [...ZOOM_STEPS].reverse().find((p) => p < cur - 1) ?? ZOOM_STEPS[0];
  api.setZoom(Math.log(next / 100) / Math.log(1.2));
}

/* ---------- 搜索 / 替换 ---------- */

const replaceInput = $('#replace-input');
const hlAll = new Highlight();
const hlActive = new Highlight();
CSS.highlights.set('mv-find', hlAll);
CSS.highlights.set('mv-find-active', hlActive);
let findMatches = [];
let findIdx = -1;
let caseSensitive = false;
let srcFindPos = 0;

function collectMatches() {
  findMatches = [];
  hlAll.clear();
  hlActive.clear();
  const q = searchInput.value;
  if (!q || state.edit) return;
  const needle = caseSensitive ? q : q.toLowerCase();
  const walker = document.createTreeWalker(contentEl, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      const p = n.parentElement;
      if (!p || p.closest('button, textarea, svg, .mermaid-block, .katex, .katex-display, pre code.language-mermaid')) return NodeFilter.FILTER_REJECT;
      return n.textContent.length ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  let node;
  while ((node = walker.nextNode())) {
    const hay = caseSensitive ? node.textContent : node.textContent.toLowerCase();
    let i = hay.indexOf(needle);
    while (i !== -1) {
      const r = document.createRange();
      r.setStart(node, i);
      r.setEnd(node, i + q.length);
      findMatches.push({ range: r, node, start: i, end: i + q.length });
      hlAll.add(r);
      i = hay.indexOf(needle, i + q.length);
    }
  }
}

function setActiveMatch(idx, keepView = false) {
  if (!findMatches.length) {
    findIdx = -1;
    searchCount.textContent = searchInput.value ? t('noMatches') : '';
    searchCount.classList.toggle('no-match', Boolean(searchInput.value));
    syncReplaceButtons();
    return;
  }
  findIdx = ((idx % findMatches.length) + findMatches.length) % findMatches.length;
  hlActive.clear();
  hlActive.add(findMatches[findIdx].range);
  searchCount.textContent = `${findIdx + 1}/${findMatches.length}`;
  searchCount.classList.remove('no-match');
  const rect = findMatches[findIdx].range.getBoundingClientRect();
  const sc = scrollEl.getBoundingClientRect();
  if (!keepView && (rect.top < sc.top + 40 || rect.bottom > sc.bottom - 40)) {
    scrollEl.scrollTo({ top: scrollEl.scrollTop + rect.top - sc.top - sc.height / 2, behavior: 'smooth' });
  }
  syncReplaceButtons();
}

function refreshFind() {
  collectMatches();
  setActiveMatch(0);
}

function syncReplaceButtons() {
  const dis = !searchInput.value || searchCount.textContent === '' || searchCount.textContent === t('noMatches');
  $('#btn-replace').disabled = dis;
  $('#btn-replace-all').disabled = dis;
}

function runFind(opts) {
  if (state.edit) api.find(searchInput.value, { ...opts, matchCase: caseSensitive });
  else if (opts && opts.findNext) setActiveMatch(findIdx + (opts.forward ? 1 : -1));
  else refreshFind();
}

function openSearch() {
  if (!state.path) { toast(t('openFirst')); return; }
  const sel = document.getSelection();
  let seedRange = null;
  if (sel.rangeCount && !sel.isCollapsed && contentEl.contains(sel.anchorNode)) {
    const t = sel.toString();
    if (t && !t.includes('\n') && t.length <= 80) {
      searchInput.value = t;
      seedRange = sel.getRangeAt(0).cloneRange();
    }
  }
  searchBar.hidden = false;
  searchOpen = true;
  searchInput.focus();
  searchInput.select();
  srcFindPos = 0;
  if (seedRange && !state.edit) {
    collectMatches();
    const at = findMatches.findIndex((m) => m.range.compareBoundaryPoints(Range.START_TO_START, seedRange) >= 0);
    setActiveMatch(at === -1 ? findMatches.length - 1 : at, true);
  } else if (searchInput.value) runFind({});
  syncReplaceButtons();
}

function closeSearch() {
  searchBar.hidden = true;
  searchOpen = false;
  searchCount.textContent = '';
  findMatches = [];
  findIdx = -1;
  hlAll.clear();
  hlActive.clear();
  api.stopFind();
}

function matchIndexOf(hay, needle, from) {
  return caseSensitive ? hay.indexOf(needle, from) : hay.toLowerCase().indexOf(needle.toLowerCase(), from);
}

function countOccurrences(hay, needle) {
  let n = 0;
  let i = matchIndexOf(hay, needle, 0);
  while (i !== -1) { n++; i = matchIndexOf(hay, needle, i + needle.length); }
  return n;
}

function replaceAllInText(hay, q, repl) {
  let out = '';
  let rest = hay;
  let at = matchIndexOf(rest, q, 0);
  while (at !== -1) {
    out += rest.slice(0, at) + repl;
    rest = rest.slice(at + q.length);
    at = matchIndexOf(rest, q, 0);
  }
  return out + rest;
}

function replaceInRawBlock(m, repl) {
  const blkEl = m.node.parentElement.closest('[data-blk]');
  const blk = state.blocks[Number(blkEl.dataset.blk)];
  const lines = state.raw.split('\n');
  const seg = lines.slice(blk.start, blk.end).join('\n');
  const at = matchIndexOf(seg, m.node.textContent.slice(m.start, m.end), 0);
  if (at === -1) return false;
  const next = seg.slice(0, at) + repl + seg.slice(at + (m.end - m.start));
  lines.splice(blk.start, blk.end - blk.start, ...next.split('\n'));
  state.raw = lines.join('\n');
  return true;
}

function replaceCurrent() {
  const q = searchInput.value;
  if (!q) return;
  const repl = replaceInput.value;
  if (state.edit) {
    let at = matchIndexOf(editor.value, q, srcFindPos);
    if (at === -1) at = matchIndexOf(editor.value, q, 0);
    if (at === -1) { toast(t('noReplace')); return; }
    pushUndo();
    editor.setRangeText(repl, at, at + q.length, 'end');
    srcFindPos = at + repl.length;
    editor.focus();
    onEditorInput();
    return;
  }
  if (!findMatches.length) { toast(t('noReplace')); return; }
  const m = findMatches[findIdx];
  pushUndo();
  if (m.node.parentElement.closest('pre')) {
    if (!replaceInRawBlock(m, repl)) { toast(t('noReplace')); return; }
    saveCurrent();
    renderMarkdown(state.raw, { preserve: true });
  } else {
    const tail = m.node.splitText(m.start);
    tail.splitText(m.end - m.start);
    tail.textContent = repl;
    syncNow();
    saveCurrent();
    updateStats();
  }
  state.pendingMutation = false;
  refreshFind();
  toast(t('replacedOne'));
}

function replaceAll() {
  const q = searchInput.value;
  if (!q) return;
  const repl = replaceInput.value;
  if (state.edit) {
    const n = countOccurrences(editor.value, q);
    if (!n) { toast(t('noReplace')); return; }
    pushUndo();
    editor.value = replaceAllInText(editor.value, q, repl);
    srcFindPos = 0;
    onEditorInput();
    toast(tf('replacedCount', { count: n }));
    return;
  }
  if (!findMatches.length) { toast(t('noReplace')); return; }
  const n = findMatches.length;
  pushUndo();
  const byNode = new Map();
  const preBlocks = new Set();
  for (const m of findMatches) {
    if (m.node.parentElement.closest('pre')) { preBlocks.add(m.node.parentElement.closest('[data-blk]')); continue; }
    if (!byNode.has(m.node)) byNode.set(m.node, []);
    byNode.get(m.node).push(m);
  }
  for (const [node, ms] of byNode) {
    ms.sort((a, b) => b.start - a.start);
    for (const m of ms) {
      const tail = node.splitText(m.start);
      tail.splitText(m.end - m.start);
      tail.textContent = repl;
    }
  }
  syncNow();
  for (const blkEl of preBlocks) {
    const blk = state.blocks[Number(blkEl.dataset.blk)];
    const lines = state.raw.split('\n');
    const seg = lines.slice(blk.start, blk.end).join('\n');
    const out = replaceAllInText(seg, q, repl);
    lines.splice(blk.start, blk.end - blk.start, ...out.split('\n'));
    state.raw = lines.join('\n');
  }
  saveCurrent();
  updateStats();
  renderMarkdown(state.raw, { preserve: true });
  state.pendingMutation = false;
  toast(tf('replacedCount', { count: n }));
}

function bindSearch() {
  $('#btn-search').addEventListener('click', openSearch);
  $('#btn-search-close').addEventListener('click', closeSearch);
  $('#btn-search-case').addEventListener('click', () => {
    caseSensitive = !caseSensitive;
    $('#btn-search-case').classList.toggle('active', caseSensitive);
    $('#btn-search-case').setAttribute('aria-pressed', String(caseSensitive));
    srcFindPos = 0;
    if (searchInput.value) runFind({});
  });
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      srcFindPos = 0;
      const v = searchInput.value;
      if (v) runFind({});
      else {
        api.stopFind();
        findMatches = [];
        hlAll.clear();
        hlActive.clear();
        searchCount.textContent = '';
      }
      syncReplaceButtons();
    }, 200);
  });
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (searchInput.value) runFind({ findNext: true, forward: !e.shiftKey });
    } else if (e.key === 'Escape') {
      closeSearch();
    }
  });
  replaceInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); replaceCurrent(); }
    else if (e.key === 'Escape') closeSearch();
  });
  $('#btn-search-prev').addEventListener('click', () => {
    if (searchInput.value) runFind({ findNext: true, forward: false });
  });
  $('#btn-search-next').addEventListener('click', () => {
    if (searchInput.value) runFind({ findNext: true, forward: true });
  });
  $('#btn-replace').addEventListener('click', replaceCurrent);
  $('#btn-replace-all').addEventListener('click', replaceAll);
}

/* ---------- 灯箱 / 链接 / 复制 ---------- */

let lbScale = 1;
let lbX = 0;
let lbY = 0;
function lbApply() {
  const img = $('#lightbox-img');
  img.style.transform = `translate(${lbX}px, ${lbY}px) scale(${lbScale})`;
  $('#lb-zoom-label').textContent = Math.round(lbScale * 100) + '%';
}
let lbOpenedAt = 0;
let lbDragEndAt = 0;
function openLightbox(src) {
  const img = $('#lightbox-img');
  img.src = src;
  img.draggable = false;
  lbScale = 1; lbX = 0; lbY = 0;
  lbApply();
  lbOpenedAt = Date.now();
  lightbox.hidden = false;
}
function closeLightbox() {
  lightbox.hidden = true;
  $('#lightbox-img').removeAttribute('src');
}
function bindLightbox() {
  $('#lb-in').addEventListener('click', (e) => { e.stopPropagation(); lbScale = Math.min(8, lbScale * 1.25); lbApply(); });
  $('#lb-out').addEventListener('click', (e) => { e.stopPropagation(); lbScale = Math.max(0.2, lbScale / 1.25); lbApply(); });
  $('#lb-reset').addEventListener('click', (e) => { e.stopPropagation(); lbScale = 1; lbX = 0; lbY = 0; lbApply(); });
  lightbox.addEventListener('wheel', (e) => {
    e.preventDefault();
    lbScale = Math.max(0.2, Math.min(8, lbScale * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
    lbApply();
  }, { passive: false });
  let panning = null;
  lightbox.addEventListener('mousedown', (e) => {
    if (e.target.closest('#lightbox-bar')) return;
    e.preventDefault();
    panning = { x: e.clientX - lbX, y: e.clientY - lbY, startX: e.clientX, startY: e.clientY, moved: false };
  });
  window.addEventListener('mousemove', (e) => {
    if (!panning) return;
    if (Math.abs(e.clientX - panning.startX) + Math.abs(e.clientY - panning.startY) > 3) panning.moved = true;
    lbX = e.clientX - panning.x;
    lbY = e.clientY - panning.y;
    lbApply();
  });
  window.addEventListener('mouseup', () => {
    if (panning && panning.moved) lbDragEndAt = Date.now();
    panning = null;
  });
  lightbox.addEventListener('click', () => {
    if (Date.now() - lbOpenedAt < 500) return;
    if (Date.now() - lbDragEndAt < 250) return;
    closeLightbox();
  });
}

/* ---------- 粘贴图片 / 纯文本 ---------- */

async function onPaste(e) {
  const cd = e.clipboardData;
  if (!cd) return;
  let imgFile = null;
  if (cd.files && cd.files.length) imgFile = [...cd.files].find((f) => f.type.startsWith('image/'));
  if (!imgFile && cd.items) {
    for (const it of cd.items) {
      if (it.type && it.type.startsWith('image/')) { imgFile = it.getAsFile(); break; }
    }
  }
  if (imgFile) {
    e.preventDefault();
    state.pendingMutation = true;
    await state.renderChain;
    const bytes = new Uint8Array(await imgFile.arrayBuffer());
    let bin = '';
    for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    const ext = (imgFile.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
    const res = await api.savePaste({ b64: btoa(bin), ext });
    if (!res || !res.rel) { toast('图片保存失败'); return; }
    const mdImg = `![pasted](${res.rel})`;
    if (state.edit && document.activeElement === editor) {
      editor.setRangeText(mdImg, editor.selectionStart, editor.selectionEnd, 'end');
      onEditorInput();
      return;
    }
    const img = document.createElement('img');
    img.src = api.toFileURL(res.abs);
    img.dataset.origSrc = res.rel;
    img.alt = 'pasted';
    img.draggable = true;
    const sel = document.getSelection();
    if (!state.edit && sel.rangeCount && contentEl.contains(sel.anchorNode)) {
      const r = sel.getRangeAt(0);
      r.collapse(false);
      r.insertNode(img);
      commitLive();
    } else {
      const p = document.createElement('p');
      p.append(img);
      contentEl.append(p);
      commitLive();
      toast('图片已保存到 assets 并插入文末');
    }
    return;
  }
  if (state.edit || state.editing || contentEl.contains(e.target)) {
    e.preventDefault();
    const plain = cd.getData('text/plain');
    const sel = document.getSelection();
    if (!state.edit && /^https?:\/\/\S+$/i.test(plain.trim()) && sel.rangeCount && !sel.isCollapsed && contentEl.contains(sel.anchorNode)) {
      document.execCommand('createLink', false, plain.trim());
      return;
    }
    document.execCommand('insertText', false, plain);
  }
}

/* ---------- 图片块拖拽排序 ---------- */

let dragBlockIdx = -1;
function bindBlockDrag() {
  contentEl.addEventListener('dragstart', (e) => {
    const origin = e.target.closest('.blk-drag') || e.target.closest('img');
    if (!origin || state.edit) return;
    const blkEl = origin.closest('[data-blk]');
    if (!blkEl) return;
    dragBlockIdx = Number(blkEl.dataset.blk);
    e.dataTransfer.setData('text/x-markview-block', String(dragBlockIdx));
    e.dataTransfer.effectAllowed = 'move';
  });
  contentEl.addEventListener('dragover', (e) => {
    if (dragBlockIdx < 0) return;
    const blkEl = e.target.closest('[data-blk]');
    if (!blkEl) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    contentEl.querySelectorAll('.drop-target').forEach((n) => n.classList.remove('drop-target'));
    blkEl.classList.add('drop-target');
  });
  contentEl.addEventListener('dragleave', (e) => {
    const blkEl = e.target.closest('[data-blk]');
    if (blkEl) blkEl.classList.remove('drop-target');
  });
  contentEl.addEventListener('drop', (e) => {
    if (dragBlockIdx < 0) return;
    const blkEl = e.target.closest('[data-blk]');
    e.preventDefault();
    contentEl.querySelectorAll('.drop-target').forEach((n) => n.classList.remove('drop-target'));
    const to = blkEl ? Number(blkEl.dataset.blk) : -1;
    const from = dragBlockIdx;
    dragBlockIdx = -1;
    if (to < 0 || to === from) return;
    moveBlock(from, to);
  });
  contentEl.addEventListener('dragend', () => {
    dragBlockIdx = -1;
    contentEl.querySelectorAll('.drop-target').forEach((n) => n.classList.remove('drop-target'));
  });
}
function moveBlock(from, to) {
  const a = state.blocks[from] && state.blocks[from].el;
  const b = state.blocks[to] && state.blocks[to].el;
  if (!a || !b || a === b) return;
  if (from < to) b.after(a);
  else b.before(a);
  state.gaps = state.blocks.map((b, i) => i < state.blocks.length - 1 ? '\n' : null);
  commitLive();
  toast('已移动块，Ctrl+Z 可撤销');
}

/* ---------- 表格工具：右键菜单 / 拖拽宽高 / 配置 ---------- */

let tableMenu = null;
function closeTableMenu() {
  if (tableMenu) { tableMenu.remove(); tableMenu = null; }
}
function readCfgFromDom(wrap) {
  const rows = [...wrap.querySelectorAll('tr')];
  const cols = rows[0] ? [...rows[0].children].map((c) => ({
    w: parseFloat(c.style.width) || undefined,
    align: c.style.textAlign || undefined,
  })) : [];
  const rr = rows.map((tr) => ({ h: parseFloat(tr.style.height) || undefined }));
  return { cols, rows: rr };
}
function insertRow(wrap, at) {
  const rows = [...wrap.querySelectorAll('tr')];
  const ref = rows[0];
  if (!ref) return;
  const tr = document.createElement('tr');
  const isHead = at === 0 && ref.parentElement.tagName === 'THEAD';
  for (let i = 0; i < ref.children.length; i++) {
    const cell = document.createElement(isHead ? 'th' : 'td');
    cell.textContent = '';
    tr.append(cell);
  }
  if (at >= rows.length) {
    (wrap.querySelector('tbody') || wrap.querySelector('table')).append(tr);
  } else {
    rows[at].parentElement.insertBefore(tr, rows[at]);
  }
}
function insertCol(wrap, at) {
  wrap.querySelectorAll('tr').forEach((tr) => {
    const cell = document.createElement(tr.parentElement.tagName === 'THEAD' ? 'th' : 'td');
    cell.textContent = '';
    if (at >= tr.children.length) tr.append(cell);
    else tr.insertBefore(cell, tr.children[at]);
  });
}
function removeRow(wrap, at) {
  const rows = [...wrap.querySelectorAll('tr')];
  if (rows.length <= 1) { toast('至少保留一行'); return; }
  rows[at].remove();
}
function removeCol(wrap, at) {
  const rows = [...wrap.querySelectorAll('tr')];
  if (!rows[0] || rows[0].children.length <= 1) { toast('至少保留一列'); return; }
  rows.forEach((tr) => { if (tr.children[at]) tr.children[at].remove(); });
}
function openTableDialog(wrap) {
  closeLinkModal();
  let cfg = null;
  try { cfg = wrap.dataset.cfg ? JSON.parse(wrap.dataset.cfg) : null; } catch {}
  if (!cfg) cfg = readCfgFromDom(wrap);
  const rows = [...wrap.querySelectorAll('tr')];
  const colCount = rows[0] ? rows[0].children.length : 0;
  const modal = document.createElement('div');
  modal.className = 'link-modal';
  const card = document.createElement('div');
  card.className = 'link-card table-card';
  card.style.width = '520px';
  const scroll = document.createElement('div');
  scroll.className = 'table-scroll';
  const title = document.createElement('h3');
  title.textContent = t('tableConfig');
  scroll.append(title);
  const colInputs = [];
  for (let i = 0; i < colCount; i++) {
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.gap = '8px';
    row.style.alignItems = 'center';
    const lab = document.createElement('label');
    lab.textContent = tf('colN', { n: i + 1 });
    lab.style.width = '64px';
    const w = document.createElement('input');
    w.type = 'number';
    w.min = '40';
    w.placeholder = t('widthPx');
    w.style.width = '90px';
    w.value = (cfg.cols && cfg.cols[i] && cfg.cols[i].w) || '';
    const al = document.createElement('select');
    al.style.flex = '1';
    for (const [v, tKey] of [['', 'defaultAlign'], ['left', 'alignLeft'], ['center', 'alignCenter'], ['right', 'alignRight']]) {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = t(tKey);
      al.append(o);
    }
    al.value = (cfg.cols && cfg.cols[i] && cfg.cols[i].align) || '';
    row.append(lab, w, al);
    scroll.append(row);
    colInputs.push({ w, al });
  }
  const rowInputs = [];
  rows.forEach((tr, i) => {
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.gap = '8px';
    row.style.alignItems = 'center';
    const lab = document.createElement('label');
    lab.textContent = tf('rowN', { n: i + 1 });
    lab.style.width = '64px';
    const h = document.createElement('input');
    h.type = 'number';
    h.min = '24';
    h.placeholder = t('heightPx');
    h.style.width = '90px';
    h.value = (cfg.rows && cfg.rows[i] && cfg.rows[i].h) || '';
    row.append(lab, h);
    scroll.append(row);
    rowInputs.push(h);
  });
  const hint = document.createElement('div');
  hint.className = 'link-err';
  hint.style.color = 'var(--fg-muted)';
  hint.textContent = t('tableHint');
  scroll.append(hint);
  const btns = document.createElement('div');
  btns.className = 'link-btns';
  const cancel = document.createElement('button');
  cancel.textContent = t('cancel');
  const apply = document.createElement('button');
  apply.textContent = t('apply');
  apply.className = 'primary';
  apply.addEventListener('click', async () => {
    const next = {
      cols: colInputs.map(({ w, al }) => ({
        w: w.value ? Math.max(40, Number(w.value)) : undefined,
        align: al.value || undefined,
      })),
      rows: rowInputs.map((h) => ({ h: h.value ? Math.max(24, Number(h.value)) : undefined })),
    };
    wrap.dataset.cfg = JSON.stringify(next);
    await commitLive();
    closeLinkModal();
    renderMarkdown(state.raw, { preserve: true });
  });
  cancel.addEventListener('click', closeLinkModal);
  btns.append(cancel, apply);
  card.append(scroll, btns);
  modal.append(card);
  modal.addEventListener('mousedown', (ev) => { if (ev.target === modal) closeLinkModal(); });
  card.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') closeLinkModal();
    if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') apply.click();
  });
  document.body.append(modal);
  linkModal = modal;
  syncInert();
  (colInputs[0] ? colInputs[0].w : cancel).focus();
}
let contextMenu = null;
let contextSubmenu = null;
let contextMenuSeq = 0;
let lastSpellContext = null;
let spellWaiters = [];
function closeContextSubmenu() {
  if (contextSubmenu) { contextSubmenu.remove(); contextSubmenu = null; }
}
function closeContextMenu() {
  closeContextSubmenu();
  if (contextMenu) { contextMenu.remove(); contextMenu = null; }
}
function requestSpellContext(t0) {
  if (lastSpellContext && lastSpellContext.at >= t0) return Promise.resolve(lastSpellContext);
  return new Promise((resolve) => {
    let done = false;
    const finish = (ctx) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      const i = spellWaiters.indexOf(finish);
      if (i >= 0) spellWaiters.splice(i, 1);
      resolve(ctx || null);
    };
    const timer = setTimeout(() => finish(null), 140);
    spellWaiters.push(finish);
  });
}
function openContextSubmenu(btn, items) {
  closeContextSubmenu();
  const sub = buildContextMenu(items, true);
  sub.classList.add('context-submenu');
  document.body.append(sub);
  const br = btn.getBoundingClientRect();
  const sw = sub.offsetWidth;
  const sh = sub.offsetHeight;
  let left = br.right + 2;
  if (left + sw > window.innerWidth - 8) left = Math.max(8, br.left - sw - 2);
  const top = Math.max(8, Math.min(br.top - 4, window.innerHeight - sh - 8));
  sub.style.left = Math.round(left) + 'px';
  sub.style.top = Math.round(top) + 'px';
  contextSubmenu = sub;
}
function buildContextMenu(items, isSubmenu = false) {
  const menu = document.createElement('div');
  menu.className = 'context-menu';
  menu.addEventListener('mousedown', (e) => e.preventDefault());
  for (const item of items) {
    if (!item) {
      const sep = document.createElement('div');
      sep.className = 'sep';
      menu.append(sep);
      continue;
    }
    const b = document.createElement('button');
    b.textContent = item.label;
    if (item.disabled) b.disabled = true;
    if (item.title) b.title = item.title;
    if (item.hint) b.dataset.hint = item.hint;
    if (item.submenu) {
      b.classList.add('has-sub');
      b.addEventListener('mouseenter', () => openContextSubmenu(b, item.submenu));
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openContextSubmenu(b, item.submenu); });
    } else {
      if (!isSubmenu) b.addEventListener('mouseenter', () => { if (contextSubmenu) closeContextSubmenu(); });
      b.addEventListener('click', () => {
        if (b.disabled) return;
        closeContextMenu();
        try { const r = item.run && item.run(); if (r && r.catch) r.catch(() => {}); } catch {}
      });
    }
    menu.append(b);
  }
  return menu;
}
function openContextMenu(x, y, items, seq = ++contextMenuSeq) {
  closeContextMenu();
  closeTableMenu();
  hideFloatBar();
  const menu = buildContextMenu(items);
  menu.dataset.seq = String(seq);
  document.body.append(menu);
  const mw = menu.offsetWidth;
  const mh = menu.offsetHeight;
  menu.style.left = Math.max(8, Math.min(x, window.innerWidth - mw - 8)) + 'px';
  menu.style.top = Math.max(8, Math.min(y, window.innerHeight - mh - 8)) + 'px';
  contextMenu = menu;
}
function hasContentSelection() {
  const sel = document.getSelection();
  return !!(sel && sel.rangeCount && !sel.isCollapsed && contentEl.contains(sel.anchorNode) && contentEl.contains(sel.focusNode));
}
async function copyToClipboard(text) {
  try {
    const ok = await api.copyText(text);
    if (!ok) toast('复制失败');
    return ok;
  } catch { toast('复制失败'); return false; }
}
async function contextCopy() {
  if (!hasContentSelection()) return;
  await copyToClipboard(document.getSelection().toString());
}
async function contextCut() {
  if (!hasContentSelection()) return;
  const sel = document.getSelection();
  const ok = await copyToClipboard(sel.toString());
  if (!ok) return;
  sel.deleteFromDocument();
  commitLive();
}
async function contextPaste() {
  const text = await api.readClipboard();
  if (!text) return;
  if (!hasContentSelection() && !(document.getSelection()?.rangeCount && contentEl.contains(document.getSelection().anchorNode))) {
    const p = contentEl.querySelector('p[data-blk]');
    if (p) placeCaret(p, true);
  }
  contentEl.focus();
  if (!document.execCommand('insertText', false, text)) {
    const sel = document.getSelection();
    if (sel && sel.rangeCount) {
      const r = sel.getRangeAt(0);
      r.deleteContents();
      const node = document.createTextNode(text);
      r.insertNode(node);
      r.setStartAfter(node);
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
      notifyContentInput('insertText', text);
    }
  }
}
function contextSelectAll() {
  contentEl.focus();
  const sel = document.getSelection();
  const r = document.createRange();
  r.selectNodeContents(contentEl);
  sel.removeAllRanges();
  sel.addRange(r);
}
function replaceMisspelledWord(word, replacement) {
  if (!word) return;
  contentEl.focus();
  const sel = document.getSelection();
  if (!sel || !sel.rangeCount) return;
  const r = sel.getRangeAt(0);
  const node = r.startContainer;
  if (node.nodeType !== 3 || !contentEl.contains(node)) return;
  const text = node.textContent || '';
  let start = -1;
  for (let i = text.indexOf(word); i !== -1; i = text.indexOf(word, i + 1)) {
    if (i <= r.startOffset && r.startOffset <= i + word.length) { start = i; break; }
  }
  if (start < 0) start = text.indexOf(word);
  if (start < 0) return;
  const rr = document.createRange();
  rr.setStart(node, start);
  rr.setEnd(node, start + word.length);
  rr.deleteContents();
  const tn = document.createTextNode(replacement);
  rr.insertNode(tn);
  const after = document.createRange();
  after.setStartAfter(tn);
  after.collapse(true);
  sel.removeAllRanges();
  sel.addRange(after);
  notifyContentInput('insertText', replacement);
}
function replaceMisspelledInEditor(word, replacement) {
  if (!word) return;
  const v = editor.value;
  const pos = editor.selectionStart;
  let at = -1;
  for (let i = v.indexOf(word); i !== -1; i = v.indexOf(word, i + 1)) {
    if (i <= pos && pos <= i + word.length) { at = i; break; }
  }
  if (at < 0) at = v.indexOf(word);
  if (at < 0) return;
  editor.focus();
  editor.setRangeText(replacement, at, at + word.length, 'end');
  onEditorInput();
}
function spellItemsFor(ctx, replaceWord) {
  const items = [];
  if (ctx.suggestions && ctx.suggestions.length) {
    for (const s of ctx.suggestions) items.push({ label: s, run: () => replaceWord(ctx.misspelledWord, s) });
  } else {
    items.push({ label: t('ctxNoSuggestions'), disabled: true });
  }
  items.push({ label: t('ctxAddToDictionary'), run: () => api.addToDictionary(ctx.misspelledWord) });
  items.push(null);
  return items;
}
function insertSubmenuItems() {
  return [
    { label: t('ctxHeading1'), run: () => insertSnippet('h1') },
    { label: t('ctxHeading2'), run: () => insertSnippet('h2') },
    { label: t('ctxHeading3'), run: () => insertSnippet('h3') },
    null,
    { label: t('ctxBulletList'), run: () => insertSnippet('ul') },
    { label: t('ctxNumberedList'), run: () => insertSnippet('ol') },
    { label: t('ctxTaskList'), run: () => insertSnippet('task') },
    { label: t('ctxQuote'), run: () => insertSnippet('quote') },
    null,
    { label: t('ctxCodeBlock'), run: () => insertSnippet('codeblock') },
    { label: t('ctxTable'), run: () => insertSnippet('table') },
    { label: t('ctxHr'), run: () => insertSnippet('hr') },
    { label: t('ctxMathBlock'), run: () => insertSnippet('math') },
    null,
    { label: t('ctxFlowchart'), run: () => insertSnippet('mflow') },
    { label: t('ctxSequence'), run: () => insertSnippet('mseq') },
    { label: t('ctxPie'), run: () => insertSnippet('mpie') },
  ];
}
function bindContextMenu() {
  contentEl.addEventListener('contextmenu', (e) => {
    if (e.target.closest('.table-wrap td, .table-wrap th')) return;
    if (e.defaultPrevented || state.edit) return;
    if (e.target.closest('input.task-list-item-checkbox, .copy-btn, .blk-drag, .blk-delete, .table-cfg-btn, .img-resize-handle, .block-overlay, .hr-bar')) return;
    // 不调用 preventDefault：让主进程 context-menu 事件拿到拼写建议，再异步补全菜单
    const selectedBefore = hasContentSelection();
    if (!selectedBefore) {
      const cr = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null;
      if (cr && contentEl.contains(cr.startContainer)) {
        const sel = document.getSelection();
        sel.removeAllRanges();
        sel.addRange(cr);
        contentEl.focus();
      }
    }
    const selected = hasContentSelection();
    const a = e.target.closest('a');
    const img = e.target.closest('img');
    const inCode = Boolean(e.target.closest('.code-block'));
    const items = [];
    if (a) {
      const href = a.getAttribute('href') || '';
      items.push({ label: t('ctxOpenLink'), run: () => handleLink(a, { preventDefault() {} }) });
      if (!href.startsWith('#')) {
        items.push({ label: t('editLink'), run: () => openLinkDialog(a) });
        items.push({ label: t('copyLinkAddress'), run: () => copyToClipboard(href) });
        items.push({ label: t('ctxRemoveLink'), run: () => { a.replaceWith(...a.childNodes); commitLive(); } });
      } else {
        items.push({ label: t('copyLinkAddress'), run: () => copyToClipboard(href) });
      }
      items.push(null);
    }
    if (img) {
      items.push({ label: t('zoomImage'), run: () => openLightbox(img.src) });
      items.push({ label: t('ctxEditImage'), run: () => {
        const blk = img.closest('[data-blk]');
        if (!blk) return;
        const idx = Number(blk.dataset.blk);
        const fresh = state.blocks[idx] && state.blocks[idx].el;
        if (!fresh) return;
        const all = [...blk.querySelectorAll('img')];
        const imgs = fresh.querySelectorAll('img');
        const at = all.indexOf(img);
        openImageDialog(imgs[at] || imgs[0], fresh, idx);
      } });
      items.push({ label: t('copyImageAddress'), run: () => copyToClipboard(img.dataset.origSrc || img.getAttribute('src') || '') });
      items.push({ label: t('ctxRemoveImage'), run: () => {
        const wrap = img.closest('.img-resize-wrap');
        const blkEl = img.closest('[data-blk]');
        (wrap || img).remove();
        if (blkEl && blkEl.isConnected && !blkEl.textContent.replace(/[\u200B\s]/g, '') && !blkEl.querySelector('img, a, code, .katex, input, hr')) blkEl.remove();
        commitLive();
      } });
      items.push(null);
    }
    items.push({ label: t('cut'), hint: 'Ctrl+X', disabled: !selected, run: contextCut });
    items.push({ label: t('copy'), hint: 'Ctrl+C', disabled: !selected, run: contextCopy });
    items.push({ label: t('paste'), hint: 'Ctrl+V', run: contextPaste });
    items.push({ label: t('selectAll'), hint: 'Ctrl+A', run: contextSelectAll });
    if (!a && !img && !inCode) {
      items.push(null);
      items.push({ label: t('contextBold'), hint: 'Ctrl+B', run: () => insertSnippet('bold') });
      items.push({ label: t('contextItalic'), hint: 'Ctrl+I', run: () => insertSnippet('italic') });
      items.push({ label: t('contextStrike'), run: () => insertSnippet('strike') });
      items.push({ label: t('contextCode'), run: () => insertSnippet('code') });
      items.push({ label: t('contextLink'), hint: 'Ctrl+K', run: () => insertSnippet('link') });
      items.push(null);
      items.push({ label: t('ctxInsert'), submenu: insertSubmenuItems() });
    }
    const t0 = Date.now();
    const seq = ++contextMenuSeq;
    const x = e.clientX;
    const y = e.clientY;
    openContextMenu(x, y, items, seq);
    requestSpellContext(t0).then((sp) => {
      if (!sp || !sp.misspelledWord) return;
      if (!contextMenu || contextMenu.dataset.seq !== String(seq)) return;
      openContextMenu(x, y, [...spellItemsFor(sp, replaceMisspelledWord), ...items], seq);
    });
  });
  document.addEventListener('mousedown', (e) => {
    if (contextMenu && !e.target.closest('.context-menu')) closeContextMenu();
  });
  scrollEl.addEventListener('scroll', closeContextMenu, { passive: true });
  window.addEventListener('resize', closeContextMenu);
}

function bindInputContextMenu() {
  document.addEventListener('contextmenu', (e) => {
    const el = e.target.closest && e.target.closest('input, textarea');
    if (!el || el.id === 'editor') return;
    if (el.closest('#content') && !el.classList.contains('block-overlay')) return;
    if (el.disabled || el.readOnly) return;
    if (el.type && /^(range|checkbox|radio|file|color|button|submit)$/i.test(el.type)) return;
    e.preventDefault();
    const getSel = () => { try { return el.value.slice(el.selectionStart, el.selectionEnd); } catch { return ''; } };
    const hasSel = () => { try { return el.selectionEnd > el.selectionStart; } catch { return false; } };
    const fireInput = (inputType, data) => {
      try { el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType, data: data || null })); }
      catch { el.dispatchEvent(new Event('input', { bubbles: true })); }
    };
    const items = [
      { label: t('cut'), hint: 'Ctrl+X', disabled: !hasSel(), run: async () => {
        const txt = getSel();
        if (!txt) return;
        const ok = await copyToClipboard(txt);
        if (!ok) return;
        el.focus();
        try { el.setRangeText('', el.selectionStart, el.selectionEnd, 'end'); } catch {}
        fireInput('deleteByCut');
      } },
      { label: t('copy'), hint: 'Ctrl+C', disabled: !hasSel(), run: () => copyToClipboard(getSel()) },
      { label: t('paste'), hint: 'Ctrl+V', run: async () => {
        const text = await api.readClipboard();
        if (!text) return;
        el.focus();
        try { el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end'); } catch { el.value += text; }
        fireInput('insertText', text);
      } },
      { label: t('selectAll'), hint: 'Ctrl+A', run: () => { el.focus(); try { el.select(); } catch {} } },
    ];
    openContextMenu(e.clientX, e.clientY, items);
  });
}

function bindTableTools() {
  contentEl.addEventListener('contextmenu', (e) => {
    if (state.edit) return;
    const cell = e.target.closest('td, th');
    if (!cell) return;
    e.preventDefault();
    closeTableMenu();
    const wrap = cell.closest('.table-wrap');
    const tr = cell.parentElement;
    const colIdx = [...tr.children].indexOf(cell);
    const rowIdx = [...wrap.querySelectorAll('tr')].indexOf(tr);
    const menu = document.createElement('div');
    menu.className = 'table-menu';
    const items = [
      [t('insertRowAbove'), () => insertRow(wrap, rowIdx)],
      [t('insertRowBelow'), () => insertRow(wrap, rowIdx + 1)],
      [t('insertColLeft'), () => insertCol(wrap, colIdx)],
      [t('insertColRight'), () => insertCol(wrap, colIdx + 1)],
      ['sep', null],
      [t('deleteRow'), () => removeRow(wrap, rowIdx)],
      [t('deleteCol'), () => removeCol(wrap, colIdx)],
    ];
    for (const [label, fn] of items) {
      if (label === 'sep') {
        const s = document.createElement('div');
        s.className = 'sep';
        menu.append(s);
        continue;
      }
      const b = document.createElement('button');
      b.textContent = label;
      b.addEventListener('click', () => {
        fn();
        closeTableMenu();
        commitBlockOf(wrap);
      });
      menu.append(b);
    }
    document.body.append(menu);
    const mw = menu.offsetWidth;
    const mh = menu.offsetHeight;
    menu.style.left = Math.max(8, Math.min(e.clientX, window.innerWidth - mw - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(e.clientY, window.innerHeight - mh - 8)) + 'px';
    tableMenu = menu;
  });
  document.addEventListener('mousedown', (e) => {
    if (tableMenu && !e.target.closest('.table-menu')) closeTableMenu();
  });
  scrollEl.addEventListener('scroll', closeTableMenu, { passive: true });
  window.addEventListener('resize', closeTableMenu);

  let resize = null;
  contentEl.addEventListener('mousedown', (e) => {
    if (state.edit || e.button !== 0) return;
    const cell = e.target.closest('td, th');
    if (!cell) return;
    const r = cell.getBoundingClientRect();
    const wrap = cell.closest('.table-wrap');
    const tr = cell.parentElement;
    const table = wrap.querySelector('table');
    if (Math.abs(e.clientX - r.right) < 6) {
      resize = { kind: 'col', wrap, idx: [...tr.children].indexOf(cell), startX: e.clientX, startW: r.width };
      table.classList.add('resizing');
      e.preventDefault();
      e.stopPropagation();
    } else if (Math.abs(e.clientY - r.bottom) < 6) {
      resize = { kind: 'row', wrap, idx: [...wrap.querySelectorAll('tr')].indexOf(tr), startY: e.clientY, startH: r.height };
      table.classList.add('resizing-row');
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
  window.addEventListener('mousemove', (e) => {
    if (resize) {
      const table = resize.wrap.querySelector('table');
      if (resize.kind === 'col') {
        const w = Math.max(40, resize.startW + (e.clientX - resize.startX));
        table.querySelectorAll('tr').forEach((tr) => {
          const c = tr.children[resize.idx];
          if (c) c.style.width = w + 'px';
        });
        table.style.tableLayout = 'fixed';
      } else {
        const h = Math.max(24, resize.startH + (e.clientY - resize.startY));
        const tr = table.querySelectorAll('tr')[resize.idx];
        if (tr) tr.style.height = h + 'px';
      }
      return;
    }
    const cell = e.target.closest && e.target.closest('td, th');
    if (cell && !state.edit) {
      const r = cell.getBoundingClientRect();
      cell.style.cursor = Math.abs(e.clientX - r.right) < 6 ? 'col-resize'
        : Math.abs(e.clientY - r.bottom) < 6 ? 'row-resize' : '';
    }
  });
  window.addEventListener('mouseup', () => {
    if (!resize) return;
    const { wrap } = resize;
    wrap.querySelector('table').classList.remove('resizing', 'resizing-row');
    wrap.dataset.cfg = JSON.stringify(readCfgFromDom(wrap));
    resize = null;
    commitBlockOf(wrap);
  });
}

async function copyText(text) {
  return await api.copyText(text);
}

async function copySelectionAs(kind) {
  const sel = document.getSelection();
  if (!sel.rangeCount || sel.isCollapsed || !contentEl.contains(sel.anchorNode)) {
    toast('请先选中要复制的文字');
    return;
  }
  const box = document.createElement('div');
  box.append(sel.getRangeAt(0).cloneContents());
  box.querySelectorAll('button, textarea.block-overlay').forEach((n) => n.remove());
  const text = kind === 'html' ? box.innerHTML : serChildren(box);
  const ok = await copyText(text);
  toast(ok ? (kind === 'html' ? '已复制为 HTML' : '已复制为 Markdown') : '复制失败：系统剪贴板不可用');
}

function handleLink(a, e) {
  const href = a.getAttribute('href') || '';
  if (href.startsWith('#')) {
    e.preventDefault();
    scrollToHeading(href.slice(1));
    return;
  }
  if (/^https?:/i.test(href)) {
    e.preventDefault();
    api.openExternal(href);
    return;
  }
  if (/^(mailto:|javascript:|data:)/i.test(href)) {
    e.preventDefault();
    return;
  }
  e.preventDefault();
  if (!state.dir) return;
  const clean = href.split('#')[0];
  if (!clean) return;
  let decoded = clean;
  try { decoded = decodeURIComponent(clean); } catch {}
  const abs = api.resolvePath(state.dir, decoded);
  if (MD_EXTS.includes(api.extname(abs).toLowerCase())) api.openPath(abs);
  else api.openLocal(abs);
}

/* ---------- 阅读视图原位编辑 ---------- */

function tagBlocks() {
  const rawTokens = md.parse(state.raw, {}).filter((t) => t.level === 0 && t.map);
  const lines = state.raw.split('\n');
  state.blocks = [];
  const children = [...contentEl.children];
  let domIdx = 0;
  for (const t of rawTokens) {
    if (t.hidden) {
      if (t.type === 'table_config' && state.blocks.length) {
        const b = state.blocks[state.blocks.length - 1];
        b.end = t.map[1];
        while (b.end > b.start && lines[b.end - 1] === '') b.end--;
        b.el.dataset.src = lines.slice(b.start, b.end).join('\n');
      }
      continue;
    }
    if (!(t.nesting === 1 || t.nesting === 0)) continue;
    const el = children[domIdx++];
    if (!el) continue;
    el.dataset.blk = state.blocks.length;
    const blk = { el, start: t.map[0], end: t.map[1], type: t.type };
    while (blk.end > blk.start && lines[blk.end - 1] === '') blk.end--;
    el.dataset.src = lines.slice(blk.start, blk.end).join('\n');
    if (t.type === 'table_open' && t.meta && t.meta.cfg) {
      blk.cfg = t.meta.cfg;
      el.dataset.cfg = JSON.stringify(t.meta.cfg);
    }
    state.blocks.push(blk);
  }
  state.gaps = state.blocks.map((b, i) => {
    const nextStart = i + 1 < state.blocks.length ? state.blocks[i + 1].start : lines.length;
    const gapLines = lines.slice(b.end, nextStart);
    return gapLines.length ? gapLines.join('\n') : null;
  });
  state.blocks.forEach((b) => {
    const src = lines.slice(b.start, b.end).join('\n');
    const labels = (src.match(/\[\^([^\]]+)\]/g) || []).map((s) => s.slice(2, -1));
    b.el.querySelectorAll('sup.footnote-ref').forEach((s, i) => {
      s.dataset.label = labels[i] || String(i + 1);
    });
    const inlineTex = (src.match(/\$([^$\n]+)\$/g) || []).map((s) => s.slice(1, -1));
    b.el.querySelectorAll('span.katex').forEach((s, i) => {
      if (!s.closest('.katex-display')) s.dataset.tex = inlineTex[i] || '';
    });
    const dispTex = (src.match(/\$\$([\s\S]*?)\$\$/g) || []).map((s) => s.slice(2, -2).trim());
    b.el.querySelectorAll('.katex-display').forEach((s, i) => {
      s.dataset.tex = dispTex[i] || '';
    });
  });
  contentEl.querySelectorAll('.task-list-item-checkbox').forEach((i) => { i.disabled = false; });
  contentEl.querySelectorAll('a').forEach((x) => {
    const href = x.getAttribute('href') || '';
    x.title = href || '';
  });
  setReadEditable();
}

function serChildren(node) {
  let out = '';
  for (const n of node.childNodes) {
    if (n.nodeType === 3) out += n.textContent.replace(/\u200B/g, '').replace(/([\\`*_\[\]])/g, '\\$1');
    else if (n.nodeType === 1) out += serInlineEl(n);
  }
  return out;
}

function rawHtmlOut(n) {
  const clone = n.cloneNode(true);
  clone.querySelectorAll('button').forEach((el) => el.remove());
  clone.querySelectorAll('.img-resize-wrap').forEach((el) => el.replaceWith(...el.childNodes));
  clone.querySelectorAll('[data-mv-html], [data-blk], [data-src], [data-cfg], [contenteditable]').forEach((el) => {
    el.removeAttribute('data-mv-html');
    el.removeAttribute('data-blk');
    el.removeAttribute('data-src');
    el.removeAttribute('data-cfg');
    el.removeAttribute('contenteditable');
  });
  clone.removeAttribute('data-mv-html');
  clone.removeAttribute('data-blk');
  clone.removeAttribute('data-src');
  clone.removeAttribute('data-cfg');
  clone.removeAttribute('contenteditable');
  clone.querySelectorAll('img[data-orig-src]').forEach((im) => {
    im.setAttribute('src', im.dataset.origSrc);
    im.removeAttribute('data-orig-src');
    im.removeAttribute('draggable');
    if ((im.getAttribute('title') || '').startsWith('点击配置图片')) im.removeAttribute('title');
  });
  clone.removeAttribute('data-orig-src');
  clone.removeAttribute('draggable');
  if ((clone.getAttribute('title') || '').startsWith('点击配置图片')) clone.removeAttribute('title');
  return clone.outerHTML;
}

function serInlineEl(n) {
  if (n.hasAttribute('data-mv-html')) return rawHtmlOut(n);
  const t = n.tagName;
  if (t === 'BR') return '  \n';
  if (t === 'DIV') return '  \n' + serChildren(n);
  if (t === 'BUTTON' || t === 'TEXTAREA' || t === 'INPUT') return '';
  if (t === 'SPAN' && n.dataset.color) return '{' + n.dataset.color + '}(' + serChildren(n) + ')';
  if (t === 'SPAN' && n.classList.contains('emoji')) return n.dataset.emoji || serChildren(n);
  if (t === 'STRONG' || t === 'B') return '**' + serChildren(n) + '**';
  if (t === 'EM' || t === 'I') return '*' + serChildren(n) + '*';
  if (t === 'DEL' || t === 'S') return '~~' + serChildren(n) + '~~';
  if (t === 'MARK') return '==' + serChildren(n) + '==';
  if (t === 'U') return '++' + serChildren(n) + '++';
  if (t === 'SUB') return '~' + serChildren(n) + '~';
  if (t === 'CODE') return '`' + n.textContent + '`';
  if (t === 'A') {
    const href = n.getAttribute('href');
    if (n.textContent === href && /^https?:/i.test(href)) return n.textContent;
    return '[' + serChildren(n) + '](' + href + ')';
  }
  if (t === 'IMG' && n.classList.contains('emoji')) return n.getAttribute('alt') || n.textContent || ':smile:';
  if (t === 'SUP' && n.classList.contains('footnote-ref')) return '[^' + (n.dataset.label || '1') + ']';
  if (t === 'SUP') return '^' + serChildren(n) + '^';
  if (n.classList.contains('katex-display')) return '$$\n' + (n.dataset.tex || '') + '\n$$';
  if (n.classList.contains('katex')) return '$' + (n.dataset.tex || '') + '$';
  if (t === 'IMG') {
    const src = n.dataset.origSrc || n.getAttribute('src');
    const alt = n.getAttribute('alt') || '';
    const width = n.dataset.width || n.getAttribute('width');
    const height = n.dataset.height || n.getAttribute('height');
    if (width || height) {
      return `<img src="${md.utils.escapeHtml(src)}" alt="${md.utils.escapeHtml(alt)}"${width ? ` width="${md.utils.escapeHtml(String(width))}"` : ''}${height ? ` height="${md.utils.escapeHtml(String(height))}"` : ''}>`;
    }
    return '![' + alt + '](' + src + ')';
  }
  return serChildren(n);
}

function inlineSer(node) {
  if (node.nodeType === 1 && node.hasAttribute('data-mv-html')) return rawHtmlOut(node);
  if (node.nodeType === 3) return node.textContent.replace(/\u200B/g, '').replace(/([\\`*_\[\]])/g, '\\$1');
  if (node.nodeType !== 1) return '';
  const t = node.tagName;
  const isInline = t === 'BR' || t === 'DIV' || t === 'BUTTON' || t === 'TEXTAREA' || t === 'INPUT' ||
    t === 'STRONG' || t === 'B' || t === 'EM' || t === 'I' || t === 'DEL' || t === 'S' || t === 'CODE' ||
    t === 'MARK' || t === 'U' || t === 'SUP' || t === 'SUB' || t === 'A' || t === 'IMG' ||
    (t === 'SPAN' && (node.dataset.color || node.classList.contains('katex') || node.classList.contains('katex-display'))) ||
    (t === 'SUP' && node.classList.contains('footnote-ref'));
  return isInline ? serInlineEl(node) : serChildren(node);
}

function listSer(list, indent) {
  const ordered = list.tagName === 'OL';
  const lines = [];
  let i = 1;
  for (const li of list.children) {
    if (li.tagName !== 'LI') continue;
    const cb = li.querySelector('input.task-list-item-checkbox');
    const marker = cb ? `- [${cb.checked ? 'x' : ' '}] ` : ordered ? `${i}. ` : '- ';
    let content = '';
    const nested = [];
    for (const n of li.childNodes) {
      if (n.nodeType === 1 && (n.tagName === 'UL' || n.tagName === 'OL')) nested.push(n);
      else if (n.nodeType === 1 && n.tagName === 'INPUT') continue;
      else content += inlineSer(n);
    }
    lines.push(' '.repeat(indent) + marker + content.trim());
    for (const nl of nested) lines.push(...listSer(nl, indent + marker.length));
    i++;
  }
  return lines;
}

function quoteSer(bq, depth) {
  const prefix = '> '.repeat(depth);
  const lines = [];
  const children = [...bq.children].filter((n) => n.tagName !== 'BUTTON');
  children.forEach((n, i) => {
    if (i) lines.push(prefix.trim());
    if (n.tagName === 'BLOCKQUOTE') lines.push(...quoteSer(n, depth + 1));
    else lines.push(prefix + inlineSer(n).trim());
  });
  return lines;
}

function tableSer(wrap, srcSlice) {
  const lines = [];
  const rows = [...wrap.querySelectorAll('tr')];
  rows.forEach((tr, idx) => {
    const cells = [...tr.children].map((c) => inlineSer(c).trim().replace(/\|/g, '\\|'));
    lines.push('| ' + cells.join(' | ') + ' |');
    if (idx === 0) lines.push(srcSlice.split('\n')[1] || '| --- | --- | --- |');
  });
  let cfg = null;
  try { cfg = wrap.dataset.cfg ? JSON.parse(wrap.dataset.cfg) : null; } catch {}
  const srcCfgLine = srcSlice.split('\n').find((l) => /^\{:table/.test(l));
  if (cfg) {
    const colCount = rows[0] ? rows[0].children.length : 0;
    cfg.cols = cfg.cols || [];
    while (cfg.cols.length < colCount) cfg.cols.push({});
    cfg.cols.length = colCount;
    cfg.rows = cfg.rows || [];
    while (cfg.rows.length < rows.length) cfg.rows.push({});
    cfg.rows.length = rows.length;
    lines.push('{:table ' + JSON.stringify(cfg) + '}');
  } else if (srcCfgLine) {
    lines.push(srcCfgLine);
  }
  return lines;
}

function blockSer(el, blk) {
  if (el.hasAttribute('data-mv-html')) return [rawHtmlOut(el)];
  if (el.dataset.mvRawTable === '1') {
    const table = el.querySelector('table');
    return table ? [rawHtmlOut(table)] : [];
  }
  let srcLines = blk && typeof blk.start === 'number' ? state.raw.split('\n').slice(blk.start, blk.end) : [];
  if (!srcLines.length && el.dataset.src) srcLines = el.dataset.src.split('\n');
  const tag = el.tagName;
  if (el.classList.contains('toc-inline')) return [el.dataset.tocSrc || '[toc]'];
  if (el.classList.contains('yaml-frontmatter')) {
    const ta = el.querySelector('textarea.block-overlay');
    if (ta) {
      const close = srcLines[srcLines.length - 1] === '...' ? '...' : '---';
      return ['---', ...ta.value.split('\n'), close];
    }
    return srcLines;
  }
  if (/^H[1-6]$/.test(tag)) return ['#'.repeat(Number(tag[1])) + ' ' + inlineSer(el).trim()];
  if (tag === 'BLOCKQUOTE') return quoteSer(el, 1);
  if (tag === 'UL' || tag === 'OL') return listSer(el, 0);
  if (el.classList.contains('table-wrap')) return tableSer(el, srcLines.join('\n'));
  if (tag === 'HR') return [];
  if (el.classList.contains('code-block') || el.classList.contains('mermaid-block') || el.querySelector('.katex-display')) {
    const ta = el.querySelector('textarea.block-overlay');
    let inner;
    if (ta) inner = ta.value;
    else if (el.classList.contains('code-block')) {
      const codeEl = el.querySelector('pre code');
      inner = codeEl ? codeEl.textContent.replace(/\n$/, '') : srcLines.slice(1, -1).join('\n');
    } else inner = srcLines.slice(1, -1).join('\n');
    if (el.querySelector('.katex-display')) return ['$$', ...inner.split('\n'), '$$'];
    return [srcLines[0], ...inner.split('\n'), srcLines[srcLines.length - 1]];
  }
  return [inlineSer(el).trim()];
}

/* ---------- 整篇实时序列化（阅读视图 = 直接编辑源码） ---------- */

function pruneEmptyInline(root) {
  for (const el of [...root.querySelectorAll('strong, b, em, i, del, s, code, mark, u, sub, span[data-color], a')]) {
    if (el.closest('pre, .katex, .mermaid-block, .yaml-frontmatter')) continue;
    if (el.querySelector('img, br, input, .katex, .katex-display')) continue;
    if (!el.textContent.replace(/[\u200B\s]/g, '')) el.remove();
  }
}

function serializeDoc(root) {
  pruneEmptyInline(root);
  const out = [];
  for (const el of root.children) {
    const ser = serializeBlockEl(el);
    if (ser === null) continue;
    out.push(ser);
    const gap = el.dataset.blk !== undefined ? state.gaps[Number(el.dataset.blk)] : '';
    if (gap !== undefined && gap !== null) out.push(gap);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}

function serializeBlockEl(el) {
  if (el.classList.contains('footnotes') || el.classList.contains('footnotes-sep') || el.classList.contains('empty-note')) return null;
  if (el.tagName === 'HR') return '---';
  const blk = state.blocks[Number(el.dataset.blk)] || { start: 0, end: 0 };
  if (el.tagName === 'PRE') return state.raw.split('\n').slice(blk.start, blk.end).join('\n');
  return blockSer(el, blk).join('\n');
}

function isEditorChromeNode(n) {
  const el = n && (n.nodeType === 1 ? n : n.parentElement);
  return !!(el && el.closest && el.closest('button, .code-head, .hr-bar, textarea.block-overlay, .img-resize-handle'));
}
function editableTextWalker(root) {
  return document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(n) { return isEditorChromeNode(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; },
  });
}
function editableTextOffset(blockEl, node, nodeOffset) {
  if (!node || node.nodeType !== 3) return null;
  let total = 0;
  const w = editableTextWalker(blockEl);
  let n;
  while ((n = w.nextNode())) {
    if (n === node) return total + Math.min(nodeOffset, n.textContent.length);
    total += n.textContent.length;
  }
  return null;
}
function caretSnapshot() {
  const sel = document.getSelection();
  if (!sel.rangeCount || !contentEl.contains(sel.anchorNode)) return null;
  const anchorEl = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
  const blockEl = anchorEl && anchorEl.closest('[data-blk]');
  if (!blockEl) return null;
  const idx = [...contentEl.children].indexOf(blockEl);
  const textOffset = editableTextOffset(blockEl, sel.anchorNode, sel.anchorOffset);
  if (textOffset !== null) return { idx, offset: textOffset };
  const r = document.createRange();
  r.selectNodeContents(blockEl);
  r.setEnd(sel.anchorNode, sel.anchorOffset);
  return { idx, offset: r.toString().length };
}

function caretRestore(snap) {
  if (!snap) return;
  const blockEl = contentEl.children[snap.idx];
  if (!blockEl) return;
  const walker = editableTextWalker(blockEl);
  let remaining = snap.offset;
  let node;
  let target = null;
  let off = 0;
  while ((node = walker.nextNode())) {
    if (remaining <= node.textContent.length) { target = node; off = remaining; break; }
    remaining -= node.textContent.length;
    target = node;
    off = node.textContent.length;
  }
  const sel = document.getSelection();
  const r = document.createRange();
  if (target) r.setStart(target, off);
  else r.selectNodeContents(blockEl);
  r.collapse(true);
  sel.removeAllRanges();
  sel.addRange(r);
}

let lastSelSnap = null;

function snapshotRange(range) {
  const startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
  const blockEl = startEl && startEl.closest('[data-blk]');
  if (!blockEl || !contentEl.contains(blockEl) || !blockEl.contains(range.endContainer)) return null;
  const idx = [...contentEl.children].indexOf(blockEl);
  let start = editableTextOffset(blockEl, range.startContainer, range.startOffset);
  if (start === null) {
    const pre = document.createRange();
    pre.selectNodeContents(blockEl);
    pre.setEnd(range.startContainer, range.startOffset);
    start = pre.toString().length;
  }
  const text = range.toString();
  return { idx, start, end: start + text.length, text };
}

function restoreRange(snap) {
  if (!snap) return null;
  const blockEl = contentEl.children[snap.idx];
  if (!blockEl) return null;
  const walker = editableTextWalker(blockEl);
  let pos = 0;
  let startNode = null;
  let startOff = 0;
  let endNode = null;
  let endOff = 0;
  let node;
  while ((node = walker.nextNode())) {
    const len = node.textContent.length;
    if (!startNode && snap.start <= pos + len) { startNode = node; startOff = snap.start - pos; }
    if (snap.end <= pos + len) { endNode = node; endOff = snap.end - pos; break; }
    pos += len;
  }
  if (!startNode || !endNode) return null;
  const r = document.createRange();
  r.setStart(startNode, startOff);
  r.setEnd(endNode, endOff);
  return r.toString() === snap.text ? r : null;
}

function getActiveRange() {
  const sel = document.getSelection();
  if (sel.rangeCount && !sel.isCollapsed) {
    const r = sel.getRangeAt(0);
    const startEl = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
    const blk = startEl && startEl.closest('[data-blk]');
    if (blk && contentEl.contains(blk) && blk.contains(r.endContainer)) return r;
  }
  return restoreRange(lastSelSnap);
}

function trackSelection() {
  const sel = document.getSelection();
  if (!sel.rangeCount) return;
  if (!contentEl.contains(sel.anchorNode) || !contentEl.contains(sel.focusNode)) return;
  if (sel.isCollapsed) { lastSelSnap = null; }
  else {
    const snap = snapshotRange(sel.getRangeAt(0));
    if (snap) lastSelSnap = snap;
  }
  updateFocusBlock();
  typewriterScroll();
}

function syncNow() {
  clearTimeout(liveTimer);
  state.raw = serializeDoc(contentEl);
  tagBlocks();
}

function flushLive() {
  if (state.edit) return;
  clearTimeout(liveTimer);
  const next = serializeDoc(contentEl);
  if (next === state.raw) return;
  pushUndo();
  syncNow();
  saveCurrent();
  updateStats();
}

async function commitLive() {
  await state.renderChain;
  pushUndo();
  syncNow();
  await saveCurrent();
  updateStats();
  state.pendingMutation = false;
}

let liveTimer = null;
function onContentInput() {
  if (state.edit) return;
  const ph = contentEl.querySelector('.empty-note');
  if (ph) {
    ph.classList.remove('empty-note');
    const placeholder = t('emptyFile');
    for (const n of [...ph.childNodes]) {
      if (n.nodeType === 3) n.textContent = n.textContent.replace(placeholder, '');
    }
  }
  clearTimeout(liveTimer);
  state.dirty = true;
  updateSaveStatus();
  liveTimer = setTimeout(async () => {
    await state.renderChain;
    const next = serializeDoc(contentEl);
    if (next === state.raw) return;
    const snap = caretSnapshot();
    pushUndo();
    state.raw = next;
    saveCurrent();
    updateStats();
    renderMarkdown(next, { preserve: true }).then(() => caretRestore(snap));
  }, 250);
}

function setReadEditable() {
  contentEl.contentEditable = state.edit ? 'false' : 'true';
  contentEl.querySelectorAll('.mermaid-block, .katex-display').forEach((n) => {
    n.contentEditable = 'false';
  });
}

function cleanupEditingDom(ed) {
  ed.el.contentEditable = 'false';
  ed.el.classList.remove('inline-editing', 'overlay-editing');
  ed.el.style.position = '';
  ed.el.style.overflow = '';
  ed.el.querySelectorAll('.block-overlay, .img-editor, .hr-bar').forEach((n) => n.remove());
}

function applyBlockEdit(index, ser) {
  const blk = state.blocks[index];
  pushUndo();
  const lines = state.raw.split('\n');
  const oldSeg = lines.slice(blk.start, blk.end);
  let out = ser;
  if (oldSeg.length && oldSeg[oldSeg.length - 1] === '' && out.length && out[out.length - 1] !== '') {
    out = [...out, ''];
  }
  state.raw = [...lines.slice(0, blk.start), ...out, ...lines.slice(blk.end)].join('\n').replace(/\n{3,}/g, '\n\n');
  saveCurrent();
  if (ser.length === 0) toast(t('blockDeleted'));
  renderMarkdown(state.raw, { preserve: true });
}

/* ---------- 撤销 / 重做 ---------- */

const undoStack = [];
const redoStack = [];
let nativeUndoOk = false;
function pushUndo() {
  undoStack.push(state.raw);
  if (undoStack.length > 50) undoStack.shift();
  redoStack.length = 0;
  nativeUndoOk = false;
}
function undo() {
  if (state.edit && document.activeElement === editor && nativeUndoOk) {
    if (document.execCommand('undo')) return;
    nativeUndoOk = false;
  }
  if (!state.edit) flushLive();
  if (!undoStack.length) { toast(t('nothingUndo')); return; }
  const snap = state.edit ? null : caretSnapshot();
  cancelEditing();
  redoStack.push(state.raw);
  state.raw = undoStack.pop();
  if (state.edit) editor.value = state.raw;
  saveCurrent();
  renderMarkdown(state.raw, { preserve: true }).then(() => { if (snap) caretRestore(snap); });
}
function redo() {
  if (state.edit && document.activeElement === editor && nativeUndoOk) {
    if (document.execCommand('redo')) return;
    nativeUndoOk = false;
  }
  if (!state.edit) flushLive();
  if (!redoStack.length) { toast(t('nothingRedo')); return; }
  const snap = state.edit ? null : caretSnapshot();
  cancelEditing();
  undoStack.push(state.raw);
  state.raw = redoStack.pop();
  if (state.edit) editor.value = state.raw;
  saveCurrent();
  renderMarkdown(state.raw, { preserve: true }).then(() => { if (snap) caretRestore(snap); });
}

function commitEditing() {
  const ed = state.editing;
  if (!ed) return;
  state.editing = null;
  const ser = blockSer(ed.el, state.blocks[ed.index]);
  cleanupEditingDom(ed);
  applyBlockEdit(ed.index, ser);
}

function cancelEditing() {
  const ed = state.editing;
  if (!ed) return;
  state.editing = null;
  cleanupEditingDom(ed);
  renderMarkdown(state.raw, { preserve: true });
}

function autoSizeOverlay(ta) {
  ta.style.height = 'auto';
  ta.style.height = Math.max(ta.scrollHeight + 2, 28) + 'px';
}
function openOverlay(el, index) {
  const blk = state.blocks[index];
  const srcLines = state.raw.split('\n').slice(blk.start, blk.end);
  el.classList.add('overlay-editing');
  const ta = document.createElement('textarea');
  ta.className = 'block-overlay';
  ta.spellcheck = false;
  ta.value = srcLines.slice(1, -1).join('\n');
  ta.addEventListener('input', () => autoSizeOverlay(ta));
  el.append(ta);
  autoSizeOverlay(ta);
  ta.focus();
  ta.setSelectionRange(ta.value.length, ta.value.length);
  state.editing = { el, index, kind: 'overlay' };
}

function placePopoverCard(wrap, card, getRect) {
  const place = () => {
    const r = getRect();
    if (!r || (!r.width && !r.height)) return;
    const cw = card.offsetWidth || 360;
    const ch = card.offsetHeight || 180;
    let left = r.left + r.width / 2 - cw / 2;
    left = Math.max(8, Math.min(window.innerWidth - cw - 8, left));
    let top = r.bottom + 8;
    if (top + ch > window.innerHeight - 8) top = r.top - ch - 8;
    top = Math.max(8, Math.min(window.innerHeight - ch - 8, top));
    card.style.left = Math.round(left) + 'px';
    card.style.top = Math.round(top) + 'px';
  };
  place();
  const onResize = () => place();
  window.addEventListener('resize', onResize);
  wrap._cleanup = () => window.removeEventListener('resize', onResize);
}
function openImageDialog(img, el, index) {
  closeLinkModal();
  const wrap = document.createElement('div');
  wrap.className = 'link-modal link-popover';
  const card = document.createElement('div');
  card.className = 'link-card';
  card.style.width = '500px';
  const title = document.createElement('h3');
  title.textContent = t('editImage');
  const r1 = document.createElement('label');
  r1.textContent = t('imageAlt');
  const ti = document.createElement('input');
  ti.value = img.getAttribute('alt') || '';
  const r2 = document.createElement('label');
  r2.textContent = t('imagePath');
  const ui = document.createElement('input');
  ui.value = img.dataset.origSrc || img.getAttribute('src') || '';
  const err = document.createElement('div');
  err.className = 'link-err';
  const btns = document.createElement('div');
  btns.className = 'link-btns';
  const pick = document.createElement('button');
  pick.textContent = t('changeImage');
  const zoom = document.createElement('button');
  zoom.textContent = t('zoomView');
  const upload = document.createElement('button');
  upload.className = 'upload-image-btn';
  upload.textContent = t('uploadImage');
  const del = document.createElement('button');
  del.textContent = t('removeImage');
  const cancel = document.createElement('button');
  cancel.textContent = t('cancel');
  const apply = document.createElement('button');
  apply.textContent = t('apply');
  apply.className = 'primary';
  const validate = () => {
    const v = ui.value.trim();
    const ok = v.length > 0 && !/\s/.test(v) && (/^(https?:\/\/|data:image\/)/i.test(v) || /^[^\\:*?"<>|]+$/.test(v));
    err.textContent = ok ? '' : t('invalidImagePath');
    return ok;
  };
  ui.addEventListener('input', validate);
  pick.addEventListener('click', async () => {
    const p = await api.pickImage();
    if (!p) return;
    const rel = api.relPath(state.dir, p).split('\\').join('/');
    ui.value = rel;
    img.dataset.origSrc = rel;
    img.src = api.toFileURL(p);
    validate();
  });
  zoom.addEventListener('click', () => { closeLinkModal(); openLightbox(img.src); });
  upload.addEventListener('click', async () => {
    const rel = img.dataset.origSrc || ui.value.trim();
    if (!rel || /^(https?:|data:)/i.test(rel)) { err.textContent = t('uploadLocalOnly'); return; }
    upload.disabled = true;
    toast(t('uploadingImage'));
    try {
      const res = await api.uploadImage(api.resolvePath(state.dir, rel));
      if (!res || !res.url) { dismissToast(); err.textContent = t('uploadFailedPrefix') + tUiText(res && res.error || t('uploadNoUrl')); return; }
      img.dataset.origSrc = res.url;
      img.src = res.url;
      ui.value = res.url;
      commitBlockOf(img);
      closeLinkModal();
      toast(t('uploadSuccess'));
    } catch (err) {
      dismissToast();
      err.textContent = t('uploadFailedPrefix') + (err && err.message || String(err));
    } finally {
      upload.disabled = false;
    }
  });
  del.addEventListener('click', () => {
    const wrap = img.closest('.img-resize-wrap');
    const blkEl = img.closest('[data-blk]');
    (wrap || img).remove();
    if (blkEl && blkEl.isConnected && !blkEl.textContent.replace(/[\u200B\s]/g, '') && !blkEl.querySelector('img, a, code, .katex, input, hr')) blkEl.remove();
    commitLive();
    closeLinkModal();
  });
  apply.addEventListener('click', () => {
    if (!validate()) return;
    const v = ui.value.trim();
    img.setAttribute('alt', ti.value);
    img.dataset.origSrc = v;
    img.src = /^(https?:|data:)/i.test(v) ? v : api.toFileURL(api.resolvePath(state.dir, v));
    commitBlockOf(img);
    closeLinkModal();
  });
  cancel.addEventListener('click', closeLinkModal);
  btns.append(pick, zoom, upload, del, cancel, apply);
  card.append(title, r1, ti, r2, ui, err, btns);
  wrap.append(card);
  wrap.addEventListener('mousedown', (ev) => { if (ev.target === wrap) closeLinkModal(); });
  card.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') closeLinkModal();
    if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') apply.click();
  });
  document.body.append(wrap);
  linkModal = wrap;
  syncInert();
  placePopoverCard(wrap, card, () => {
    if (!img.isConnected) return null;
    const r = img.getBoundingClientRect();
    return r.width || r.height ? r : null;
  });
  ti.focus();
}

function openHrBar(el, index) {
  el.style.position = 'relative';
  el.style.overflow = 'visible';
  const bar = document.createElement('div');
  bar.className = 'hr-bar';
  const del = document.createElement('button');
  del.textContent = t('deleteHr');
  del.addEventListener('click', commitEditing);
  const cancel = document.createElement('button');
  cancel.textContent = t('cancel');
  cancel.addEventListener('click', cancelEditing);
  bar.append(del, cancel);
  el.append(bar);
  state.editing = { el, index, kind: 'hr' };
  del.focus();
}

function onContentClick(e) {
  if (state.edit) {
    const img = e.target.closest('img');
    if (img) { openLightbox(img.src); return; }
    const a = e.target.closest('a');
    if (a) handleLink(a, e);
    return;
  }
  if (e.target.closest('.copy-btn, .blk-drag, .blk-delete, .table-cfg-btn, .hr-bar, .code-head')) return;
  if (state.editing && state.editing.el.contains(e.target)) return;
  if (state.editing) {
    if (state.editing.kind === 'hr') cancelEditing();
    else commitEditing();
    return;
  }
  if (e.target === contentEl) {
    const last = contentEl.lastElementChild;
    if (last && e.clientY > last.getBoundingClientRect().bottom) {
      e.preventDefault();
      if (last.tagName === 'P' && !last.textContent.trim()) { placeCaret(last, false); return; }
      const p = document.createElement('p');
      p.append(document.createElement('br'));
      contentEl.append(p);
      placeCaret(p, false);
      return;
    }
  }
  const imgEl = e.target.closest('img');
  if (imgEl && contentEl.contains(imgEl)) {
    e.preventDefault();
    openLightbox(imgEl.src);
    return;
  }
  const a0 = e.target.closest('a');
  if (a0) {
    const href = a0.getAttribute('href') || '';
    e.preventDefault();
    if (e.ctrlKey || e.metaKey || href.startsWith('#')) { handleLink(a0, e); return; }
    const sel = document.getSelection();
    const inside = !!(sel && sel.rangeCount && (a0 === sel.anchorNode || a0.contains(sel.anchorNode)));
    if (!inside) {
      let r = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null;
      if (!r || !(a0 === r.startContainer || a0.contains(r.startContainer))) {
        r = document.createRange();
        r.selectNodeContents(a0);
      }
      if (sel) { sel.removeAllRanges(); sel.addRange(r); }
      contentEl.focus();
    }
    return;
  }
  const cb = e.target.closest('input.task-list-item-checkbox');
  if (cb) return;
  const blkEl = e.target.closest('[data-blk]');
  if (!blkEl) return;
  const isHr = blkEl.tagName === 'HR';
  const isOverlay = blkEl.classList.contains('mermaid-block') || blkEl.classList.contains('yaml-frontmatter') || !!blkEl.querySelector('.katex-display');
  if (!(isHr || isOverlay)) return;
  syncNow();
  const index = Number(blkEl.dataset.blk);
  const fresh = state.blocks[index] && state.blocks[index].el;
  if (!fresh || !fresh.isConnected) return;
  if (isHr) { openHrBar(fresh, index); return; }
  openOverlay(fresh, index);
}

let hoverBlk = null;
let linkModal = null;
function closeLinkModal() {
  if (linkModal) {
    if (linkModal._cleanup) linkModal._cleanup();
    linkModal.remove();
    linkModal = null;
  }
  syncInert();
}
function commitBlockOf(el) {
  commitLive();
}
function validLinkUrl(v) {
  return /^(https?:\/\/|mailto:)[^\s]+$/i.test(v) || /^[#./][^\s]*$/.test(v);
}
function openLinkDialog(a, isNew = false) {
  closeLinkModal();
  hideFloatBar();
  const wrap = document.createElement('div');
  wrap.className = 'link-modal link-popover';
  const card = document.createElement('div');
  card.className = 'link-card';
  const title = document.createElement('h3');
  title.textContent = isNew ? t('insertLinkDialog') : t('editLinkDialog');
  const r1 = document.createElement('label');
  r1.textContent = t('linkName');
  const ti = document.createElement('input');
  ti.value = a.textContent;
  const r2 = document.createElement('label');
  r2.textContent = t('linkUrl');
  const ui = document.createElement('input');
  ui.value = a.getAttribute('href') || '';
  const err = document.createElement('div');
  err.className = 'link-err';
  const btns = document.createElement('div');
  btns.className = 'link-btns';
  const open = document.createElement('button');
  open.textContent = t('openLink');
  const unlink = document.createElement('button');
  unlink.textContent = t('removeLink');
  const cancel = document.createElement('button');
  cancel.textContent = t('cancel');
  const apply = document.createElement('button');
  apply.textContent = t('apply');
  apply.className = 'primary';
  const validate = () => {
    const nameOk = ti.value.trim().length > 0;
    const urlOk = validLinkUrl(ui.value.trim());
    err.textContent = !nameOk ? t('linkNameRequired') : !urlOk ? t('invalidLinkUrl') : '';
    return nameOk && urlOk;
  };
  ti.addEventListener('input', validate);
  ui.addEventListener('input', validate);
  apply.addEventListener('click', () => {
    if (!validate()) return;
    a.textContent = ti.value.trim();
    a.setAttribute('href', ui.value.trim());
    commitBlockOf(a);
    closeLinkModal();
  });
  unlink.addEventListener('click', () => {
    a.replaceWith(...a.childNodes);
    commitLive();
    closeLinkModal();
  });
  open.addEventListener('click', () => {
    const url = ui.value.trim();
    if (!validLinkUrl(url)) { validate(); return; }
    if (url.startsWith('#')) { scrollToHeading(url.slice(1)); closeLinkModal(); return; }
    if (/^https?:/i.test(url)) api.openExternal(url);
    else if (/\.(md|markdown|mdown|mkd|txt)$/i.test(url)) api.openPath(api.resolvePath(state.dir, url));
    else api.openLocal(api.resolvePath(state.dir, url));
    closeLinkModal();
  });
  cancel.addEventListener('click', cancelLink);
  btns.append(open, unlink, cancel, apply);
  card.append(title, r1, ti, r2, ui, err, btns);
  wrap.append(card);
  wrap.addEventListener('mousedown', (ev) => { if (ev.target === wrap) cancelLink(); });
  card.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') cancelLink();
    if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') apply.click();
  });
  document.body.append(wrap);
  linkModal = wrap;
  syncInert();
  placePopoverCard(wrap, card, () => {
    if (a && a.isConnected && a.getClientRects().length) {
      const r = a.getBoundingClientRect();
      if (r.width || r.height) return r;
    }
    const sel = document.getSelection();
    if (sel && sel.rangeCount) {
      const rr = sel.getRangeAt(0).getBoundingClientRect();
      if (rr.width || rr.height) return rr;
    }
    return null;
  });
  ti.focus();
  ti.select();

  function cancelLink() {
    if (isNew && !a.getAttribute('href') && a.parentNode) a.replaceWith(...a.childNodes);
    closeLinkModal();
  }
  wrap._cancel = cancelLink;
}
function clearHover() {
  if (!hoverBlk) return;
  hoverBlk.classList.remove('blk-hover', 'blk-tools-below');
  hoverBlk.querySelectorAll('.blk-delete, .blk-drag, .table-cfg-btn').forEach((b) => b.remove());
  hoverBlk = null;
}

function bindBlockHover() {
  contentEl.addEventListener('mouseover', (e) => {
    if (state.edit || state.editing) return;
    const blkEl = e.target.closest('[data-blk]');
    if (blkEl === hoverBlk) return;
    clearHover();
    if (!blkEl) return;
    hoverBlk = blkEl;
    blkEl.classList.add('blk-hover');
    const host = blkEl.classList.contains('code-block') ? blkEl.querySelector('.code-head') : blkEl;
    const drag = document.createElement('button');
    drag.className = 'blk-drag';
    drag.textContent = '⋮⋮';
    drag.title = t('dragBlock');
    drag.draggable = true;
    drag.addEventListener('mousedown', (ev) => ev.stopPropagation());
    host.append(drag);
    const btn = document.createElement('button');
    btn.className = 'blk-delete';
    btn.textContent = t('delete');
    btn.title = t('deleteBlockTip');
    btn.addEventListener('mousedown', (ev) => ev.stopPropagation());
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      clearHover();
      blkEl.remove();
      commitLive();
    });
    host.append(btn);
    if (!blkEl.classList.contains('table-wrap')) drag.style.right = ((btn.offsetWidth || 45) + 4) + 'px';
    if (!blkEl.classList.contains('code-block') && !blkEl.classList.contains('table-wrap') && blkEl.tagName !== 'HR') {
      const sr = scrollEl.getBoundingClientRect();
      const br = blkEl.getBoundingClientRect();
      blkEl.classList.toggle('blk-tools-below', br.top - sr.top < 28);
    }
    if (blkEl.classList.contains('table-wrap')) {
      const tbl = blkEl.querySelector('table');
      const cfgBtn = document.createElement('button');
      cfgBtn.className = 'table-cfg-btn';
      cfgBtn.textContent = t('configure');
      cfgBtn.title = t('tableCfgTip');
      cfgBtn.addEventListener('mousedown', (ev) => ev.stopPropagation());
      cfgBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        openTableDialog(blkEl);
      });
      blkEl.append(cfgBtn);
      const gap = 6;
      const wDrag = drag.offsetWidth || 24;
      const wCfg = cfgBtn.offsetWidth || 45;
      const wDel = btn.offsetWidth || 45;
      const total = wDrag + wCfg + wDel + gap * 2;
      const wrapRect = blkEl.getBoundingClientRect();
      const tblRect = tbl.getBoundingClientRect();
      const place = (leftStart) => {
        let x = leftStart;
        for (const [el, w] of [[drag, wDrag], [cfgBtn, wCfg], [btn, wDel]]) {
          el.style.left = Math.round(x) + 'px';
          el.style.right = 'auto';
          el.style.top = '4px';
          el.style.bottom = 'auto';
          x += w + gap;
        }
      };
      if (wrapRect.right - tblRect.right >= total + 12) place(tblRect.right - wrapRect.left + 8);
      else if (tblRect.left - wrapRect.left >= total + 12) place(tblRect.left - wrapRect.left - total - 8);
      else place(Math.max(4, wrapRect.width - total - 4));
    }
  });
  contentEl.addEventListener('mouseleave', clearHover);
}

function placeCaret(el, atEnd = true) {
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(!atEnd);
  const sel = document.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

function notifyContentInput(inputType, data) {
  contentEl.dispatchEvent(new InputEvent('input', { bubbles: true, inputType, data }));
}

function onReadBeforeInput(e) {
  if (state.edit || state.editing || e.inputType !== 'insertText' || !e.data || e.ctrlKey || e.metaKey || e.altKey) return;
  const sel = document.getSelection();
  if (!sel.rangeCount) return;
  const range = sel.getRangeAt(0);
  if (!contentEl.contains(range.commonAncestorContainer)) return;
  const preAnc = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
  if (preAnc && preAnc.closest('pre, .code-block')) return;

  if (e.data === ' ' && range.collapsed) {
    const startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
    const block = startEl?.closest('p[data-blk]');
    const text = block?.textContent || '';
    const heading = /^(#{1,6})$/.exec(text);
    const list = /^([-+*]|\d+[.)]|>)$/.exec(text);
    if (block && (heading || list || text === '>')) {
      e.preventDefault();
      let target;
      let replacement;
      if (heading) {
        replacement = document.createElement('h' + heading[1].length);
        target = replacement;
      } else if (list) {
        replacement = list[1] === '>' ? document.createElement('blockquote') : document.createElement(/^\d/.test(list[1]) ? 'ol' : 'ul');
        target = document.createElement('li');
        if (list[1] === '>') {
          target = document.createElement('p');
          replacement.append(target);
        } else {
          replacement.append(target);
        }
      }
      replacement.dataset.blk = block.dataset.blk;
      replacement.dataset.src = block.dataset.src;
      block.replaceWith(replacement);
      placeCaret(target, false);
      notifyContentInput(e.inputType, e.data);
      return;
    }
  }

  const tags = { '*': 'strong', '_': 'em', '~': 'del', '`': 'code' };
  const tag = tags[e.data];
  if (tag && !range.collapsed) {
    e.preventDefault();
    const el = document.createElement(tag);
    try { range.surroundContents(el); }
    catch { el.append(range.extractContents()); range.insertNode(el); }
    notifyContentInput(e.inputType, e.data);
    return;
  }

  if (range.collapsed && (e.data === ']' || e.data === ')' || e.data === '}') && range.startContainer.nodeType === 3 && range.startContainer.textContent[range.startOffset] === e.data) {
    e.preventDefault();
    range.setStart(range.startContainer, range.startOffset + 1);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
    notifyContentInput(e.inputType, e.data);
    return;
  }

  const pairs = { '[': '[]', '(': '()', '{': '{}' };
  const pair = pairs[e.data];
  if (pair && range.collapsed) {
    e.preventDefault();
    const text = document.createTextNode(pair);
    range.insertNode(text);
    range.setStart(text, 1);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
    notifyContentInput(e.inputType, e.data);
  }
}

function autoInlineFormat() {
  const sel = document.getSelection();
  if (!sel.rangeCount || !sel.isCollapsed) return;
  const node = sel.anchorNode;
  if (!node || node.nodeType !== 3 || !contentEl.contains(node)) return;
  if (node.parentElement?.closest('code, pre, .katex, .mermaid-block, .yaml-frontmatter')) return;
  const offset = sel.anchorOffset;
  const sibs = [];
  for (let p = node; p && p.nodeType === 3; p = p.previousSibling) sibs.unshift(p);
  let text = '';
  for (const s of sibs) text += (s === node ? s.textContent.slice(0, offset) : s.textContent);
  const rules = [
    { re: /!\[([^\]\n]*)\]\(([^)\n]+)\)$/, kind: 'img' },
    { re: /\[([^\]\n]+)\]\(([^)\n]+)\)$/, kind: 'link' },
    { re: /\*\*([^*\n]+)\*\*$/, tag: 'strong' },
    { re: /__([^_\n]+)__$/, tag: 'strong' },
    { re: /~~([^~\n]+)~~$/, tag: 'del' },
    { re: /==([^=\n]+)==$/, tag: 'mark' },
    { re: /\+\+([^+\n]+)\+\+$/, tag: 'u' },
    { re: /`([^`\n]+)`$/, tag: 'code' },
    { re: /\$([^$\n]+)\$$/, kind: 'math' },
    { re: /\^([^\^\n]+)\^$/, tag: 'sup' },
    { re: /(?<!\*)\*([^*\n]+)\*(?!\*)$/, tag: 'em' },
    { re: /(?<!_)_([^_\n]+)_(?!_)$/, tag: 'em' },
    { re: /(?<!~)~([^~\n]+)~(?!~)$/, tag: 'sub' },
  ];
  for (const rule of rules) {
    const m = rule.re.exec(text);
    if (!m) continue;
    const start = text.length - m[0].length;
    let acc = 0;
    let startNode = node;
    let startOff = 0;
    for (const s of sibs) {
      const len = s === node ? offset : s.textContent.length;
      if (start <= acc + len) { startNode = s; startOff = start - acc; break; }
      acc += len;
    }
    const range = document.createRange();
    range.setStart(startNode, startOff);
    range.setEnd(node, offset);
    let el;
    if (rule.kind === 'img') {
      el = document.createElement('img');
      el.setAttribute('alt', m[1]);
      el.setAttribute('src', m[2]);
    } else if (rule.kind === 'link') {
      el = document.createElement('a');
      el.textContent = m[1];
      el.setAttribute('href', m[2]);
      el.title = m[2] || '';
    } else if (rule.kind === 'math') {
      const tmp = document.createElement('span');
      tmp.innerHTML = katex.renderToString(m[1], { throwOnError: false, displayMode: false });
      el = tmp.firstChild;
      el.dataset.tex = m[1];
      el.contentEditable = 'false';
    } else {
      el = document.createElement(rule.tag);
      el.textContent = m[1];
    }
    range.deleteContents();
    range.insertNode(el);
    if (rule.kind === 'img') fixImages();
    let anchor = el.nextSibling;
    if (!anchor || anchor.nodeType !== 3) { anchor = document.createTextNode(''); el.after(anchor); }
    if (!anchor.textContent) anchor.textContent = '\u200B';
    const after = document.createRange();
    after.setStart(anchor, anchor.textContent.length);
    after.collapse(true);
    sel.removeAllRanges();
    sel.addRange(after);
    return;
  }
}

function readSmartKey(e) {
  if (state.edit || state.editing || e.ctrlKey || e.metaKey || e.altKey) return false;
  const sel = document.getSelection();
  if (!sel.rangeCount) return false;
  const node = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
  const li = node?.closest('li');

  if (e.key === 'Backspace' && !e.shiftKey && sel.isCollapsed && node) {
    const range = sel.getRangeAt(0);
    const atStart = (el) => {
      const pre = document.createRange();
      pre.selectNodeContents(el);
      pre.setEnd(range.startContainer, range.startOffset);
      return pre.toString().length === 0;
    };
    const h = node.closest('h1, h2, h3, h4, h5, h6');
    if (h && h.parentElement === contentEl && atStart(h)) {
      e.preventDefault();
      const p = document.createElement('p');
      p.dataset.blk = h.dataset.blk;
      while (h.firstChild) p.append(h.firstChild);
      h.replaceWith(p);
      placeCaret(p, false);
      notifyContentInput('deleteContentBackward');
      return true;
    }
    if (li && contentEl.contains(li) && atStart(li)) {
      const list = li.parentElement;
      const outerLi = list.parentElement?.closest('li');
      if (outerLi) {
        e.preventDefault();
        outerLi.after(li);
        if (!list.children.length) list.remove();
        placeCaret(li, false);
        notifyContentInput('deleteContentBackward');
        return true;
      }
      if (!li.previousElementSibling) {
        e.preventDefault();
        const p = document.createElement('p');
        const nested = [];
        [...li.childNodes].forEach((n) => {
          if (n.nodeType === 1 && (n.tagName === 'UL' || n.tagName === 'OL')) nested.push(n);
          else if (!(n.nodeType === 1 && n.tagName === 'INPUT')) p.append(n);
        });
        list.before(p);
        nested.forEach((nl) => p.after(nl));
        li.remove();
        if (!list.children.length) list.remove();
        placeCaret(p, false);
        notifyContentInput('deleteContentBackward');
        return true;
      }
    }
  }

  if (li && contentEl.contains(li)) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const range = sel.getRangeAt(0);
      if (!li.textContent.trim() && !li.querySelector('ul, ol')) {
        const list = li.parentElement;
        const replacement = document.createElement('p');
        replacement.dataset.blk = list.dataset.blk;
        replacement.dataset.src = list.dataset.src;
        list.replaceWith(replacement);
        placeCaret(replacement, false);
      } else {
        const next = document.createElement('li');
        const checkbox = li.querySelector('input.task-list-item-checkbox');
        if (checkbox) {
          const box = document.createElement('input');
          box.type = 'checkbox';
          box.className = checkbox.className;
          box.disabled = false;
          next.append(box);
        }
        const pre = document.createRange();
        pre.selectNodeContents(li);
        pre.setEnd(range.startContainer, range.startOffset);
        if (pre.toString().length === 0) {
          if (!next.textContent.trim()) next.append(document.createElement('br'));
          li.before(next);
          placeCaret(next, false);
        } else {
          const tail = document.createRange();
          tail.selectNodeContents(li);
          tail.setStart(range.startContainer, range.startOffset);
          next.append(tail.extractContents());
          next.querySelectorAll(':scope > ul, :scope > ol').forEach((nl) => li.append(nl));
          if (!next.textContent.trim()) next.append(document.createElement('br'));
          li.after(next);
          placeCaret(next, false);
        }
      }
      notifyContentInput('insertLineBreak');
      return true;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const list = li.parentElement;
      if (e.shiftKey) {
        const outer = list.parentElement?.closest('li');
        if (outer) {
          list.after(li);
        } else if (li.firstChild?.nodeType === 3) {
          li.firstChild.textContent = li.firstChild.textContent.replace(/^( {1,2}|\t)/, '');
        }
      } else {
        const previous = li.previousElementSibling;
        if (previous?.tagName === 'LI') {
          let nested = [...previous.children].find((el) => el.tagName === 'UL' || el.tagName === 'OL');
          if (!nested) {
            nested = document.createElement(list.tagName === 'OL' ? 'ol' : 'ul');
            previous.append(nested);
          }
          nested.append(li);
        } else if (li.firstChild?.nodeType === 3) {
          li.firstChild.textContent = '  ' + li.firstChild.textContent;
        }
      }
      notifyContentInput('insertText', '  ');
      return true;
    }
    return false;
  }

  if (e.key === 'Enter' && !e.shiftKey && !sel.toString()) {
    const block = node?.closest('p, h1, h2, h3, h4, h5, h6');
    if (!block || block.parentElement !== contentEl || block.dataset.blk === undefined) return false;
    const range = sel.getRangeAt(0);
    if (!range.collapsed) return false;
    const pre = document.createRange();
    pre.selectNodeContents(block);
    pre.setEnd(range.startContainer, range.startOffset);
    if (pre.toString().length !== 0 || !block.textContent.trim()) return false;
    e.preventDefault();
    const p = document.createElement('p');
    p.dataset.blk = block.dataset.blk;
    p.append(document.createElement('br'));
    block.before(p);
    placeCaret(p, false);
    return true;
  }
  return false;
}

function bindContent() {
  contentEl.addEventListener('click', onContentClick);
  contentEl.addEventListener('beforeinput', onReadBeforeInput);
  contentEl.addEventListener('paste', onPaste);
  contentEl.addEventListener('input', onContentInput);
  contentEl.addEventListener('input', (e) => {
    if (state.edit || state.editing) return;
    if (e.inputType === 'insertText' && e.data && /[*_`~=\]+$)^]/.test(e.data)) autoInlineFormat();
  });
  contentEl.addEventListener('change', (e) => {
    if (e.target && e.target.matches && e.target.matches('input.task-list-item-checkbox')) commitLive();
  });
  document.addEventListener('selectionchange', trackSelection);
  bindBlockHover();
  bindBlockDrag();
  bindImageResizeTools();
  bindLightbox();
  bindTableTools();
  bindContextMenu();
  bindInputContextMenu();
  contentEl.addEventListener('dblclick', (e) => {
    const img = e.target.closest('img');
    if (img) openLightbox(img.src);
  });
  contentEl.addEventListener('keydown', (e) => {
    if (state.editing) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); commitEditing(); }
      else if (e.key === 'Escape') { e.preventDefault(); cancelEditing(); }
      return;
    }
    if (!state.edit) {
      const sel = getSelection();
      const anchorNode = sel && sel.rangeCount ? sel.anchorNode : null;
      const anchorEl = anchorNode && (anchorNode.nodeType === 1 ? anchorNode : anchorNode.parentElement);
      if (anchorEl && anchorEl.closest('pre') && contentEl.contains(anchorEl)) {
        const insertPlain = (text) => {
          const range = sel.getRangeAt(0);
          if (!range.collapsed) range.deleteContents();
          const tn = document.createTextNode(text);
          range.insertNode(tn);
          const after = document.createRange();
          after.setStartAfter(tn);
          after.collapse(true);
          sel.removeAllRanges();
          sel.addRange(after);
          notifyContentInput('insertText', text);
        };
        if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          insertPlain('\n');
          return;
        }
        if (e.key === 'Tab') {
          e.preventDefault();
          insertPlain('  ');
          return;
        }
      }
    }
    if (!state.edit && e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const sel = getSelection();
      const anchorNode = sel && sel.rangeCount ? sel.anchorNode : null;
      const anchorEl = anchorNode && (anchorNode.nodeType === 1 ? anchorNode : anchorNode.parentElement);
      const cell = anchorEl?.closest('td, th') || null;
      if (cell && contentEl.contains(cell)) {
        e.preventDefault();
        const wrap = cell.closest('.table-wrap') || cell.closest('table');
        if (wrap) {
          const cells = [...wrap.querySelectorAll('td, th')];
          const next = cells[cells.indexOf(cell) + (e.shiftKey ? -1 : 1)];
          if (next) {
            const r = document.createRange();
            r.selectNodeContents(next);
            sel.removeAllRanges();
            sel.addRange(r);
            next.scrollIntoView({ block: 'nearest' });
          }
        }
        return;
      }
    }
    if (!state.edit && readSmartKey(e)) return;
    if (!state.edit && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      state.renderChain.then(() => {
        syncNow();
        saveCurrent();
        updateStats();
      });
    }
  });
  contentEl.addEventListener('focusout', (e) => {
    if (state.edit) return;
    const rt = e.relatedTarget;
    if (rt && (contentEl.contains(rt) || rt.closest('.link-modal') || rt.closest('.table-menu') || rt.closest('.context-menu') || rt.closest('#lightbox') || rt.closest('.color-panel') || rt.closest('#float-bar'))) return;
    if (state.editing) {
      if (state.editing.kind === 'hr') cancelEditing();
      else commitEditing();
      return;
    }
    clearTimeout(liveTimer);
    Promise.resolve().then(() => state.renderChain).then(() => {
      const next = serializeDoc(contentEl);
      if (next === state.raw) return;
      state.raw = next;
      renderMarkdown(next, { preserve: true });
    }).catch(() => {});
  });
}

/* ---------- 拖拽打开 ---------- */

const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');

function bindDragDrop() {
  window.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth++;
    dropOverlay.hidden = false;
  });
  window.addEventListener('dragover', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });
  window.addEventListener('dragleave', (e) => {
    if (!hasFiles(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) dropOverlay.hidden = true;
  });
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    dropOverlay.hidden = true;
    const file = e.dataTransfer.files[0];
    if (!file) return;
    const p = api.getPathForFile(file);
    if (!p) { toast('无法获取文件路径'); return; }
    const ext = api.extname(p).toLowerCase();
    if (IMAGE_EXTS.includes(ext)) {
      if (!state.path || state.edit) { toast('请在阅读视图打开文档后拖入图片'); return; }
      const rel = api.relPath(state.dir, p).split('\\').join('/');
      const range = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null;
      const sel = document.getSelection();
      if (range && contentEl.contains(range.startContainer)) {
        sel.removeAllRanges();
        sel.addRange(range);
      }
      document.execCommand('insertText', false, `![${api.basename(p)}](${rel})`);
      toast('已插入图片引用');
      return;
    }
    if (!MD_EXTS.includes(ext)) {
      toast('仅支持 Markdown / 文本文件，图片拖入正文可插入引用');
      return;
    }
    api.openPath(p);
  });
}

/* ---------- 文档导航 / 收藏 ---------- */

function openDocument(p, options = {}) {
  if (p) api.openPath(p, options);
}

function updateNavButtons() {
  const back = $('#btn-nav-back');
  const forward = $('#btn-nav-forward');
  back.disabled = navIndex <= 0;
  forward.disabled = navIndex < 0 || navIndex >= navHistory.length - 1;
}

function navigateHistory(delta) {
  const next = navIndex + delta;
  if (next < 0 || next >= navHistory.length) return;
  navIndex = next;
  updateNavButtons();
  openDocument(navHistory[navIndex], { history: delta < 0 ? 'back' : 'forward' });
}

function recordNavigation(p) {
  if (navHistory[navIndex] === p) return;
  navHistory.splice(navIndex + 1);
  navHistory.push(p);
  if (navHistory.length > 50) navHistory.shift();
  navIndex = navHistory.length - 1;
  updateNavButtons();
}

function renderFavorites() {
  const list = $('#favorite-list');
  list.innerHTML = '';
  if (!state.favorites.length) {
    const hint = document.createElement('div');
    hint.className = 'tree-hint';
    hint.textContent = t('noFavorites');
    list.append(hint);
    return;
  }
  for (const p of state.favorites) {
    const row = document.createElement('button');
    row.className = 'favorite-row';
    row.title = p;
    row.classList.toggle('active', p === state.path);
    const name = document.createElement('span');
    name.className = 'tree-name';
    name.textContent = api.basename(p);
    const dir = document.createElement('span');
    dir.className = 'favorite-dir';
    dir.textContent = api.dirname(p);
    row.append(name, dir);
    row.addEventListener('click', () => openDocument(p));
    list.append(row);
  }
}

async function toggleFavorite() {
  if (!state.path) { toast(t('openFirst')); return; }
  const favorites = state.favorites.includes(state.path)
    ? state.favorites.filter((p) => p !== state.path)
    : [...state.favorites, state.path];
  await api.setConfig({ favorites });
  state.favorites = favorites;
  renderFavorites();
  updateFavoriteButton();
}

function updateFavoriteButton() {
  const active = state.favorites.includes(state.path);
  $('#btn-favorite').classList.toggle('active', active);
  $('#btn-favorite').setAttribute('aria-pressed', String(active));
}

function jumpToLine(line) {
  const target = Number(line);
  if (!target) return;
  contentEl.querySelectorAll('.search-jump').forEach((el) => el.classList.remove('search-jump'));
  if (state.edit) {
    const lines = state.raw.split('\n');
    const pos = lines.slice(0, target - 1).reduce((sum, text) => sum + text.length + 1, 0);
    editor.focus();
    editor.setSelectionRange(pos, pos);
    editor.scrollTop = Math.max(0, (target - 1) * 20 - editor.clientHeight / 2);
    return;
  }
  const block = state.blocks.find((b) => target > b.start && target <= b.end);
  if (!block) return;
  block.el.classList.add('search-jump');
  block.el.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

/* ---------- 欢迎页 / 最近文件 ---------- */

function renderRecent(recent) {
  const wrap = $('#recent-wrap');
  const list = $('#recent-list');
  list.innerHTML = '';
  if (!recent || !recent.length) { wrap.hidden = true; return; }
  wrap.hidden = false;
  for (const p of recent) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.className = 'recent-item';
    btn.title = p;
    const name = document.createElement('span');
    name.className = 'recent-name';
    name.textContent = api.basename(p);
    const dir = document.createElement('span');
    dir.className = 'recent-dir';
    dir.textContent = api.dirname(p);
    btn.append(name, dir);
    btn.addEventListener('click', () => api.openPath(p));
    li.append(btn);
    list.append(li);
  }
}

/* ---------- 编辑与保存 ---------- */

function toggleEdit(on) {
  if (on && !state.path) { toast('请先打开一个 Markdown 文件'); return; }
  if (on && !state.edit) flushLive();
  hideFloatBar();
  state.edit = on;
  document.body.classList.toggle('edit-mode', on);
  editorWrap.hidden = !on;
  $('#btn-edit').classList.toggle('active', on);
  $('#btn-edit').setAttribute('aria-pressed', String(on));
  if (on) {
    const pMax = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
    const ratio = pMax > 0 ? scrollEl.scrollTop / pMax : 0;
    editor.value = state.raw;
    editor.setSelectionRange(0, 0);
    editor.focus({ preventScroll: true });
    editor.scrollTop = ratio * Math.max(0, editor.scrollHeight - editor.clientHeight);
    scrollEl.scrollTop = ratio * pMax;
  }
  setReadEditable();
  api.editChanged(on);
  updateSaveStatus();
  if (searchOpen && searchInput.value) {
    srcFindPos = 0;
    if (on) { hlAll.clear(); hlActive.clear(); api.find(searchInput.value, { matchCase: caseSensitive }); }
    else refreshFind();
  }
}

function updateSaveStatus() {
  const el = $('#stat-save');
  el.classList.toggle('save-failed', Boolean(state.saveFailed));
  el.textContent = state.saveFailed ? t('saveFailed')
    : state.dirty ? t('unsaved')
    : state.lastSave ? tf('autosaveTime', { time: state.lastSave.toTimeString().slice(0, 8) }) : t('autosave');
  el.title = state.saveFailed ? t('saveErrorHint') : t('saveHint');
}

async function saveCurrent() {
  if (!state.path) return;
  clearTimeout(saveTimer);
  const res = await api.saveFile(state.raw);
  if (res && res.saved) {
    state.lastSave = new Date();
    state.dirty = false;
    state.saveFailed = false;
    updateSaveStatus();
  } else {
    state.saveFailed = true;
    updateSaveStatus();
    toast('保存失败');
  }
}

async function createNewFile() {
  const res = await api.newFile();
  if (!res || res.canceled || res.saved) return;
  if (res.error === 'exists') { toast(t('fileExists')); return; }
  toast(t('newFileFailed') + tUiText(res.error || ''));
}

async function saveFileAs() {
  if (!state.path) { toast(t('openFirst')); return; }
  commitEditing();
  flushLive();
  const content = state.raw;
  const res = await api.saveAs(content);
  if (!res || res.canceled) return;
  if (res.saved) {
    clearTimeout(saveTimer);
    clearTimeout(liveTimer);
    state.lastSave = new Date();
    state.dirty = false;
    state.saveFailed = false;
    updateSaveStatus();
    toast(tf('savedAs', { name: api.basename(res.path) }));
  } else if (res.error) {
    toast(t('saveAsFailed') + tUiText(res.error));
  }
}

function onEditorInput() {
  state.raw = editor.value;
  state.dirty = true;
  updateSaveStatus();
  clearTimeout(renderTimer);
  renderTimer = setTimeout(() => renderMarkdown(state.raw, { preserve: true }), 300);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveCurrent, 250);
}

async function flushEditRender() {
  if (!state.edit) return;
  clearTimeout(renderTimer);
  await renderMarkdown(state.raw, { preserve: true });
}

const SOURCE_PAIRS = { '*': '**', '_': '__', '~': '~~', '`': '``', '[': '[]', '(': '()', '{': '{}' };

function sourceSmartKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  const editor = e.currentTarget;
  const value = editor.value;
  const start = editor.selectionStart;
  const end = editor.selectionEnd;

  if (e.key === 'Tab') {
    e.preventDefault();
    pushUndo();
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const lineEnd = value.indexOf('\n', end);
    const stop = lineEnd < 0 ? value.length : lineEnd;
    const lines = value.slice(lineStart, stop).split('\n');
    const transformed = lines.map((line) => e.shiftKey ? line.replace(/^( {1,2}|\t)/, '') : '  ' + line);
    const text = transformed.join('\n');
    editor.setRangeText(text, lineStart, stop, 'end');
    const firstRemoved = lines[0].length - transformed[0].length;
    const totalRemoved = value.slice(lineStart, stop).length - text.length;
    const nextStart = e.shiftKey ? Math.max(lineStart, start - firstRemoved) : start + 2;
    const nextEnd = e.shiftKey ? Math.max(nextStart, end - totalRemoved) : end + 2 * lines.length;
    editor.setSelectionRange(nextStart, nextEnd);
    onEditorInput();
    return true;
  }

  if (e.key === 'Enter' && !e.shiftKey) {
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const line = value.slice(lineStart, start);
    const match = /^(\s*)([-+*]|\d+[.)])\s+(?:\[([ xX])\]\s+)?(.*)$/.exec(line);
    if (!match) return false;
    e.preventDefault();
    pushUndo();
    const indent = match[1];
    const marker = match[2];
    const task = match[3] !== undefined;
    const content = match[4];
    if (!content.trim()) {
      editor.setRangeText(indent, lineStart, start, 'end');
      onEditorInput();
      return true;
    }
    const nextMarker = /^\d/.test(marker) ? marker.replace(/\d+/, (n) => String(Number(n) + 1)) : marker;
    const prefix = indent + nextMarker + ' ' + (task ? '[ ] ' : '');
    editor.setRangeText('\n' + prefix, start, end, 'end');
    onEditorInput();
    return true;
  }

  const pair = SOURCE_PAIRS[e.key];
  if (!pair) return false;
  if (start === end && value[start] === pair[1]) return false;
  e.preventDefault();
  pushUndo();
  if (start !== end) {
    editor.setRangeText(pair[0] + value.slice(start, end) + pair[1], start, end, 'end');
  } else {
    editor.setRangeText(pair, start, end, 'end');
    editor.setSelectionRange(start + 1, start + 1);
  }
  onEditorInput();
  return true;
}

function bindEditor() {
  editor.addEventListener('input', onEditorInput);
  editor.addEventListener('input', () => { nativeUndoOk = true; });
  editor.addEventListener('paste', onPaste);
  editor.addEventListener('keydown', (e) => {
    if (sourceSmartKey(e)) return;
    if (e.key === 'Escape') {
      editor.blur();
    }
  });
  editor.addEventListener('scroll', () => {
    if (state.edit) syncScroll(editor, scrollEl);
  });
  editor.addEventListener('contextmenu', (e) => {
    const getSel = () => ({ s: editor.selectionStart, e: editor.selectionEnd });
    const hasSel = () => editor.selectionEnd > editor.selectionStart;
    const items = [
      { label: t('cut'), hint: 'Ctrl+X', disabled: !hasSel(), run: async () => {
        const { s: a, e: b } = getSel();
        const ok = await copyToClipboard(editor.value.slice(a, b));
        if (!ok) return;
        editor.focus();
        editor.setRangeText('', a, b, 'end');
        onEditorInput();
      } },
      { label: t('copy'), hint: 'Ctrl+C', disabled: !hasSel(), run: () => { const { s: a, e: b } = getSel(); return copyToClipboard(editor.value.slice(a, b)); } },
      { label: t('paste'), hint: 'Ctrl+V', run: async () => {
        const text = await api.readClipboard();
        if (!text) return;
        const { s: a, e: b } = getSel();
        editor.focus();
        editor.setRangeText(text, a, b, 'end');
        onEditorInput();
      } },
      { label: t('selectAll'), hint: 'Ctrl+A', run: () => { editor.focus(); editor.select(); } },
    ];
    const t0 = Date.now();
    const seq = ++contextMenuSeq;
    const x = e.clientX;
    const y = e.clientY;
    openContextMenu(x, y, items, seq);
    requestSpellContext(t0).then((sp) => {
      if (!sp || !sp.misspelledWord) return;
      if (!contextMenu || contextMenu.dataset.seq !== String(seq)) return;
      openContextMenu(x, y, [...spellItemsFor(sp, replaceMisspelledInEditor), ...items], seq);
    });
  });
}

/* ---------- 插入片段 ---------- */

function buildInsertDefs() {
  return {
    h1: { block: '# ', ph: t('phHeading') },
    h2: { block: '## ', ph: t('phHeading') },
    h3: { block: '### ', ph: t('phHeading') },
    bold: { wrap: ['**', '**'], ph: t('phBoldText') },
    italic: { wrap: ['*', '*'], ph: t('phItalicText') },
    strike: { wrap: ['~~', '~~'], ph: t('phStrikeText') },
    underline: { wrap: ['++', '++'], ph: t('phUnderlineText') },
    mark: { wrap: ['==', '=='], ph: t('phMarkText') },
    sup: { wrap: ['^', '^'], ph: t('sup') },
    sub: { wrap: ['~', '~'], ph: t('sub') },
    code: { wrap: ['`', '`'], ph: t('phCodeText') },
    link: { wrap: ['[', '](https://)'], ph: t('phLinkText'), selectTail: 'https://' },
    codeblock: { block: '```language\n', ph: t('phCodeText'), tail: '\n```\n' },
    table: { raw: t('tplTable') },
    ul: { block: '- ', ph: t('phListText') },
    ol: { block: '1. ', ph: t('phListText') },
    task: { block: '- [ ] ', ph: t('phTaskText') },
    quote: { block: '> ', ph: t('phQuoteText') },
    hr: { raw: '\n---\n' },
    math: { block: '$$\n', ph: 'E = mc^2', tail: '\n$$\n' },
    imath: { wrap: ['$', '$'], ph: 'E = mc^2' },
    h4: { block: '#### ', ph: t('phHeading') },
    h5: { block: '##### ', ph: t('phHeading') },
    h6: { block: '###### ', ph: t('phHeading') },
    mflow: { raw: t('tplMflow') },
    mseq: { raw: t('tplMseq') },
    mpie: { raw: t('tplMpie') },
  };
}
let INSERT_DEFS = buildInsertDefs();

function applyColorRange(range, color) {
  const startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
  const blkEl = startEl.closest('[data-blk]');
  if (color === 'clear') {
    blkEl.querySelectorAll('span[data-color]').forEach((sp) => {
      if (range.intersectsNode(sp)) sp.replaceWith(...sp.childNodes);
    });
  } else {
    const span = document.createElement('span');
    span.dataset.color = color;
    span.style.color = color;
    try { range.surroundContents(span); }
    catch { span.append(range.extractContents()); range.insertNode(span); }
  }
}

async function applyColor(color) {
  await state.renderChain;
  const range = getActiveRange();
  if (!range) { toast('请先选中要着色的文字'); return; }
  applyColorRange(range, color);
  document.getSelection().removeAllRanges();
  lastSelSnap = null;
  commitLive();
}

const THEME_COLORS = ['#cf222e', '#bc4c00', '#9a6700', '#1a7f37', '#0969da', '#8250df', '#656d76'];
const STANDARD_COLORS = ['#c00000', '#ff0000', '#ffc000', '#ffff00', '#92d050', '#00b050', '#00b0f0', '#0070c0', '#002060', '#7030a0'];
let colorPanel = null;

function closeColorPanel() {
  if (colorPanel) { colorPanel.remove(); colorPanel = null; }
  syncInert();
}

function normalizeHex(v) {
  let s = String(v || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(s)) s = s.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
  return '#' + s.toLowerCase();
}

async function openColorPanel() {
  if (!state.path) { toast('请先打开一个 Markdown 文件'); return; }
  closeColorPanel();
  await state.renderChain;
  const sel = document.getSelection();
  const snap = lastSelSnap || (sel.rangeCount && !sel.isCollapsed ? snapshotRange(sel.getRangeAt(0)) : null);
  if (!state.edit && !snap) { toast(t('selectColor')); return; }

  const wrap = document.createElement('div');
  wrap.className = 'link-modal color-panel';
  const card = document.createElement('div');
  card.className = 'link-card cp-card';
  const title = document.createElement('h3');
  title.textContent = t('textColor');

  const mkSwatches = (labelText, colors) => {
    const sec = document.createElement('div');
    sec.className = 'cp-section';
    const lab = document.createElement('div');
    lab.className = 'cp-label';
    lab.textContent = labelText;
    const grid = document.createElement('div');
    grid.className = 'cp-swatches';
    for (const c of colors) {
      const b = document.createElement('button');
      b.className = 'cp-swatch';
      b.style.background = c;
      b.title = c;
      b.addEventListener('click', () => applyFromPanel(c));
      grid.append(b);
    }
    sec.append(lab, grid);
    return sec;
  };

  const custom = document.createElement('div');
  custom.className = 'cp-custom';
  const hexInput = document.createElement('input');
  hexInput.className = 'cp-hex';
  hexInput.placeholder = '#000000';
  hexInput.spellcheck = false;
  hexInput.maxLength = 7;
  const preview = document.createElement('span');
  preview.className = 'cp-preview';
  const pick = document.createElement('button');
  pick.className = 'cp-pick';
  pick.title = t('eyedropperTip');
  pick.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14"><path fill="currentColor" d="M13.35 2.65a2.5 2.5 0 0 0-3.54 0L8.4 4.06l-.7-.7a.75.75 0 0 0-1.06 1.06l.7.7-4.6 4.6a2 2 0 0 0-.55 1.03l-.42 1.9a.75.75 0 0 0 .89.89l1.9-.42a2 2 0 0 0 1.03-.55l4.6-4.6.7.7a.75.75 0 0 0 1.06-1.06l-.7-.7 1.41-1.41a2.5 2.5 0 0 0 0-3.54Z"/></svg><span>' + t('eyedropper') + '</span>';
  const native = document.createElement('input');
  native.type = 'color';
  native.className = 'cp-native';
  native.value = '#cf222e';
  const err = document.createElement('div');
  err.className = 'link-err cp-err';
  custom.append(hexInput, preview, pick, native);

  const btns = document.createElement('div');
  btns.className = 'link-btns';
  const clear = document.createElement('button');
  clear.textContent = t('clearColor');
  const cancel = document.createElement('button');
  cancel.textContent = t('cancel');
  const apply = document.createElement('button');
  apply.textContent = t('apply');
  apply.className = 'primary';
  btns.append(clear, cancel, apply);

  const refreshPreview = () => {
    const hex = normalizeHex(hexInput.value);
    preview.style.background = hex || 'transparent';
    preview.classList.toggle('invalid', !hex && hexInput.value.trim() !== '');
    err.textContent = !hex && hexInput.value.trim() !== '' ? t('invalidColor') : '';
  };
  hexInput.addEventListener('input', refreshPreview);
  hexInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); apply.click(); }
  });
  pick.addEventListener('click', async () => {
    if (window.EyeDropper) {
      try {
        const res = await new EyeDropper().open();
        hexInput.value = res.sRGBHex;
        refreshPreview();
      } catch {}
    } else {
      native.click();
    }
  });
  native.addEventListener('input', () => {
    hexInput.value = native.value;
    refreshPreview();
  });
  apply.addEventListener('click', () => {
    const hex = normalizeHex(hexInput.value);
    if (!hex) { refreshPreview(); if (!hexInput.value.trim()) err.textContent = t('colorInputHint'); return; }
    applyFromPanel(hex);
  });
  clear.addEventListener('click', () => applyFromPanel('clear'));
  cancel.addEventListener('click', closeColorPanel);
  wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) closeColorPanel(); });
  card.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeColorPanel(); });

  card.append(title, mkSwatches(t('themeColors'), THEME_COLORS), mkSwatches(t('standardColors'), STANDARD_COLORS), custom, err, btns);
  wrap.append(card);
  document.body.append(wrap);
  colorPanel = wrap;
  syncInert();
  hexInput.focus();

  async function applyFromPanel(color) {
    closeColorPanel();
    if (state.edit) {
      pushUndo();
      const s = editor.selectionStart;
      const e = editor.selectionEnd;
      if (color === 'clear') {
        const stripped = editor.value.slice(s, e).replace(/\{[^{}]+\}\(([^()]*)\)/g, '$1');
        editor.setRangeText(stripped, s, e, 'end');
      } else {
        const inner = editor.value.slice(s, e) || t('colorText');
        editor.setRangeText(`{${color}}(${inner})`, s, e, 'end');
      }
      editor.focus();
      onEditorInput();
      return;
    }
    await state.renderChain;
    const range = restoreRange(snap) || getActiveRange();
    if (!range) { toast(t('selectionLost')); return; }
    applyColorRange(range, color);
    document.getSelection().removeAllRanges();
    lastSelSnap = null;
    commitLive();
  }
}

async function insertSnippet(key) {
  if (!state.path) { toast('请先打开一个 Markdown 文件'); return; }
  if (key === 'color:panel') { openColorPanel(); return; }
  if (key.startsWith('color:') && !state.edit) { await applyColor(key.slice(6)); return; }
  if (key === 'color:clear' && state.edit) {
    pushUndo();
    const s = editor.selectionStart;
    const e = editor.selectionEnd;
    const stripped = editor.value.slice(s, e).replace(/\{[^{}]+\}\(([^()]*)\)/g, '$1');
    editor.setRangeText(stripped, s, e, 'end');
    editor.focus();
    onEditorInput();
    return;
  }
  if (key.startsWith('color:') && state.edit) {
    pushUndo();
    const s = editor.selectionStart;
    const e = editor.selectionEnd;
    const inner = editor.value.slice(s, e) || t('colorText');
    editor.setRangeText(`{${key.slice(6)}}(${inner})`, s, e, 'end');
    editor.focus();
    onEditorInput();
    return;
  }
  const wrapTags = { bold: 'STRONG', italic: 'EM', strike: 'DEL', code: 'CODE', underline: 'U', mark: 'MARK', sup: 'SUP', sub: 'SUB' };
  if (wrapTags[key]) {
    if (state.edit) {
      pushUndo();
      const s = editor.selectionStart;
      const e = editor.selectionEnd;
      const def = INSERT_DEFS[key];
      const inner = editor.value.slice(s, e) || def.ph;
      editor.setRangeText(def.wrap[0] + inner + def.wrap[1], s, e, 'end');
      editor.setSelectionRange(s + def.wrap[0].length, s + def.wrap[0].length + inner.length);
      editor.focus();
      onEditorInput();
      return;
    }
    await state.renderChain;
    flushLive();
    const range = getActiveRange();
    if (range && !range.collapsed) {
      const tag = wrapTags[key];
      let anc = range.commonAncestorContainer;
      if (anc.nodeType === 3) anc = anc.parentElement;
      const wrapped = anc.closest(tag.toLowerCase());
      if (wrapped && wrapped.contains(range.startContainer) && wrapped.contains(range.endContainer)) {
        wrapped.replaceWith(...wrapped.childNodes);
      } else {
        const el = document.createElement(tag);
        try { range.surroundContents(el); }
        catch { el.append(range.extractContents()); range.insertNode(el); }
      }
      document.getSelection().removeAllRanges();
      lastSelSnap = null;
      commitLive();
      return;
    }
    const sel = document.getSelection();
    if (!sel.rangeCount || !contentEl.contains(sel.anchorNode)) { toast(t('insertSelectOrCaret')); return; }
    const r = sel.getRangeAt(0);
    const el = document.createElement(wrapTags[key]);
    el.textContent = INSERT_DEFS[key].ph;
    r.insertNode(el);
    const r2 = document.createRange();
    r2.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(r2);
    commitLive();
    return;
  }
  if (!state.edit && key === 'link') {
    await state.renderChain;
    flushLive();
    linkFromSelection();
    return;
  }
  if (!state.edit && (/^h[1-6]$/.test(key) || key === 'ul' || key === 'ol' || key === 'task' || key === 'quote')) {
    await state.renderChain;
    flushLive();
    const sel = document.getSelection();
    const range = getActiveRange();
    let anchorEl = null;
    if (range) anchorEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
    else if (sel.rangeCount && contentEl.contains(sel.anchorNode)) anchorEl = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
    let block = anchorEl;
    while (block && block !== contentEl && block.parentElement !== contentEl) block = block.parentElement;
    if (!block || block === contentEl || block.dataset.blk === undefined) { toast(t('insertCaretInParagraph')); return; }
    const li = anchorEl.closest('li');
    const hm = /^h([1-6])$/.exec(key);
    const inlineOnly = (n) => !(n.nodeType === 1 && (n.tagName === 'UL' || n.tagName === 'OL' || n.tagName === 'INPUT'));

    if (hm) {
      const h = document.createElement('h' + hm[1]);
      if (li && contentEl.contains(li)) {
        const list = li.parentElement;
        [...li.childNodes].forEach((n) => { if (inlineOnly(n)) h.append(n); });
        const afterList = document.createElement(list.tagName);
        while (li.nextElementSibling) afterList.append(li.nextElementSibling);
        li.remove();
        list.after(h);
        if (afterList.children.length) h.after(afterList);
        if (!list.children.length) list.remove();
      } else if (/^(P|H[1-6])$/.test(block.tagName)) {
        h.dataset.blk = block.dataset.blk;
        while (block.firstChild) h.append(block.firstChild);
        block.replaceWith(h);
      } else { toast(t('blockNoHeading')); return; }
      placeCaret(h, true);
      commitLive();
      return;
    }

    if (key === 'quote') {
      if (block.tagName === 'BLOCKQUOTE') {
        const frag = document.createDocumentFragment();
        let first = null;
        [...block.children].forEach((ch) => {
          const p = document.createElement('p');
          while (ch.firstChild) p.append(ch.firstChild);
          if (!first) first = p;
          frag.append(p);
        });
        block.replaceWith(frag);
        if (first) placeCaret(first, true);
      } else if (/^(P|H[1-6])$/.test(block.tagName)) {
        const bq = document.createElement('blockquote');
        bq.dataset.blk = block.dataset.blk;
        const p = document.createElement('p');
        while (block.firstChild) p.append(block.firstChild);
        bq.append(p);
        block.replaceWith(bq);
        placeCaret(p, true);
      } else { toast(t('blockNoQuote')); return; }
      commitLive();
      return;
    }

    const ordered = key === 'ol';
    if (block.tagName === 'UL' || block.tagName === 'OL') {
      const hasTask = !!block.querySelector('input.task-list-item-checkbox');
      const sameType = (key === 'task' && hasTask) || (key === 'ul' && block.tagName === 'UL' && !hasTask) || (key === 'ol' && block.tagName === 'OL' && !hasTask);
      if (sameType) {
        const frag = document.createDocumentFragment();
        let first = null;
        [...block.children].forEach((item) => {
          if (item.tagName !== 'LI') return;
          const p = document.createElement('p');
          [...item.childNodes].forEach((n) => { if (inlineOnly(n)) p.append(n); });
          if (!first) first = p;
          frag.append(p);
        });
        block.replaceWith(frag);
        if (first) placeCaret(first, true);
      } else {
        const newList = document.createElement(ordered ? 'ol' : 'ul');
        newList.dataset.blk = block.dataset.blk;
        [...block.children].forEach((item) => {
          if (item.tagName !== 'LI') return;
          const newLi = document.createElement('li');
          if (key === 'task') {
            const box = document.createElement('input');
            box.type = 'checkbox';
            box.className = 'task-list-item-checkbox';
            newLi.append(box);
          }
          [...item.childNodes].forEach((n) => { if (n.nodeType !== 1 || n.tagName !== 'INPUT') newLi.append(n); });
          newList.append(newLi);
        });
        block.replaceWith(newList);
        placeCaret(newList.firstChild, true);
      }
      commitLive();
      return;
    }
    if (/^(P|H[1-6])$/.test(block.tagName)) {
      const list = document.createElement(ordered ? 'ol' : 'ul');
      list.dataset.blk = block.dataset.blk;
      const item = document.createElement('li');
      if (key === 'task') {
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.className = 'task-list-item-checkbox';
        item.append(box);
      }
      while (block.firstChild) item.append(block.firstChild);
      list.append(item);
      block.replaceWith(list);
      placeCaret(item, true);
      commitLive();
      return;
    }
    toast(t('blockNoList'));
    return;
  }
  if (!state.edit && (key === 'hr' || key === 'codeblock' || key === 'table' || key === 'math' || key === 'mflow' || key === 'mseq' || key === 'mpie')) {
    await state.renderChain;
    flushLive();
    const sel = document.getSelection();
    const range = getActiveRange();
    let anchorEl = null;
    if (range) anchorEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
    else if (sel.rangeCount && contentEl.contains(sel.anchorNode)) anchorEl = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
    let block = anchorEl;
    while (block && block !== contentEl && block.parentElement !== contentEl) block = block.parentElement;
    const valid = block && block !== contentEl && block.dataset.blk !== undefined;
    const def = INSERT_DEFS[key];
    const raw = (def.raw ? def.raw : (def.block || '') + (def.ph || '') + (def.tail || '')).trim();
    const lines = state.raw.split('\n');
    const ci = valid ? [...contentEl.children].indexOf(block) : contentEl.children.length - 1;
    const blk = valid ? state.blocks[Number(block.dataset.blk)] : null;
    const at = blk ? blk.end : lines.length;
    pushUndo();
    state.raw = [...lines.slice(0, at), '', ...raw.split('\n'), '', ...lines.slice(at)].join('\n').replace(/\n{3,}/g, '\n\n');
    saveCurrent();
    updateStats();
    await renderMarkdown(state.raw, { preserve: true });
    const newEl = contentEl.children[ci + 1];
    if (newEl) {
      if (key === 'codeblock') openOverlay(newEl, Number(newEl.dataset.blk));
      else if (key === 'table') { const cell = newEl.querySelector('td, th'); if (cell) placeCaret(cell, false); }
      else { const next = contentEl.children[ci + 2]; if (next) placeCaret(next, false); }
    }
    return;
  }
  if (!state.edit) toggleEdit(true);
  pushUndo();
  if (key === 'footnote') {
    const s = editor.selectionStart;
    const e = editor.selectionEnd;
    editor.setRangeText('[^note]', s, e, 'end');
    editor.value += t('footnoteNote');
    editor.focus();
    onEditorInput();
    return;
  }
  let def = INSERT_DEFS[key];
  if (key === 'image') {
    const p = await api.pickImage();
    if (!p) return;
    const rel = api.relPath(state.dir, p).split('\\').join('/');
    def = { raw: `![${api.basename(p)}](${rel})` };
  }
  if (!def) return;
  const s = editor.selectionStart;
  const e = editor.selectionEnd;
  const v = editor.value;
  const sel = v.slice(s, e);
  let text;
  let innerStart = -1;
  let innerLen = 0;
  if (def.raw) {
    text = def.raw;
  } else if (def.wrap) {
    const inner = sel || def.ph;
    text = def.wrap[0] + inner + def.wrap[1];
    innerStart = s + def.wrap[0].length;
    innerLen = inner.length;
    if (def.selectTail) {
      innerStart = s + def.wrap[0].length + inner.length + def.wrap[1].indexOf(def.selectTail);
      innerLen = def.selectTail.length;
    }
  } else {
    const inner = sel || def.ph;
    const prefix = s > 0 && v[s - 1] !== '\n' ? '\n' : '';
    text = prefix + def.block + inner + (def.tail || '\n');
    innerStart = s + prefix.length + def.block.length;
    innerLen = inner.length;
  }
  editor.setRangeText(text, s, e, 'end');
  if (innerStart >= 0) editor.setSelectionRange(innerStart, innerStart + innerLen);
  editor.focus();
  onEditorInput();
}

/* ---------- 选区浮动工具栏 ---------- */

const floatBar = $('#float-bar');
let floatTimer = null;

function hideFloatBar() {
  clearTimeout(floatTimer);
  floatBar.hidden = true;
}

function blockOfRange(range) {
  const el = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
  const blk = el && el.closest('[data-blk]');
  return blk && contentEl.contains(blk) && blk.contains(range.endContainer) ? blk : null;
}

function updateFloatBar() {
  if (state.edit || !state.path || colorPanel || linkModal || tableMenu) { hideFloatBar(); return; }
  const sel = document.getSelection();
  if (!sel.rangeCount || sel.isCollapsed || !contentEl.contains(sel.anchorNode) || !contentEl.contains(sel.focusNode)) { hideFloatBar(); return; }
  const range = sel.getRangeAt(0);
  if (!range.toString().trim() || !blockOfRange(range)) { hideFloatBar(); return; }
  const aEl = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
  if (aEl.closest('.mermaid-block, .katex, .katex-display, pre')) { hideFloatBar(); return; }
  const rect = range.getBoundingClientRect();
  if (!rect.width && !rect.height) { hideFloatBar(); return; }
  floatBar.hidden = false;
  const bw = floatBar.offsetWidth;
  const bh = floatBar.offsetHeight;
  let x = rect.left + rect.width / 2 - bw / 2;
  x = Math.max(8, Math.min(window.innerWidth - bw - 8, x));
  let y = rect.top - bh - 8;
  if (y < 8) y = rect.bottom + 8;
  y = Math.max(8, Math.min(y, window.innerHeight - bh - 8));
  floatBar.style.left = x + 'px';
  floatBar.style.top = y + 'px';
  const tags = { bold: 'strong', italic: 'em', strike: 'del', code: 'code' };
  floatBar.querySelectorAll('button[data-fmt]').forEach((b) => {
    const t = tags[b.dataset.fmt];
    if (t) b.classList.toggle('active', !!aEl.closest(t));
    else if (b.dataset.fmt === 'swatch') b.classList.toggle('active', !!aEl.closest(`span[data-color="${b.dataset.color}"]`));
  });
}

function toggleWrap(tag) {
  const sel = document.getSelection();
  if (!sel.rangeCount || sel.isCollapsed) return;
  const range = sel.getRangeAt(0);
  if (!blockOfRange(range)) { toast('请在同一段落内选择文字'); return; }
  let anc = range.commonAncestorContainer;
  if (anc.nodeType === 3) anc = anc.parentElement;
  const wrapped = anc.closest(tag.toLowerCase());
  if (wrapped && wrapped.contains(range.startContainer) && wrapped.contains(range.endContainer)) {
    const parent = wrapped.parentNode;
    while (wrapped.firstChild) parent.insertBefore(wrapped.firstChild, wrapped);
    parent.removeChild(wrapped);
    parent.normalize();
    sel.removeAllRanges();
  } else {
    const el = document.createElement(tag);
    try { range.surroundContents(el); }
    catch { el.append(range.extractContents()); range.insertNode(el); }
    sel.removeAllRanges();
    const r2 = document.createRange();
    r2.selectNodeContents(el);
    sel.addRange(r2);
  }
  commitLive();
}

function clearInlineFormat() {
  const range = getActiveRange();
  if (!range) { toast('请先选中文字'); return; }
  const blk = blockOfRange(range);
  if (!blk || blk.tagName === 'PRE') { toast('代码块请在源码模式编辑'); return; }
  blk.querySelectorAll('strong, b, em, i, del, s, u, code, mark, sup, sub, span[data-color], a').forEach((el) => {
    if (range.intersectsNode(el)) el.replaceWith(...el.childNodes);
  });
  document.getSelection().removeAllRanges();
  lastSelSnap = null;
  commitLive();
}

function linkFromSelection() {
  const range = getActiveRange();
  if (!range) { toast('请先选中链接文字'); return; }
  const a = document.createElement('a');
  a.setAttribute('href', '');
  try { range.surroundContents(a); }
  catch { a.append(range.extractContents()); range.insertNode(a); }
  openLinkDialog(a, true);
}

function bindFloatBar() {
  floatBar.addEventListener('mousedown', (e) => e.preventDefault());
  floatBar.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-fmt]');
    if (!btn) return;
    const fmt = btn.dataset.fmt;
    if (fmt === 'bold') toggleWrap('STRONG');
    else if (fmt === 'italic') toggleWrap('EM');
    else if (fmt === 'strike') toggleWrap('DEL');
    else if (fmt === 'code') toggleWrap('CODE');
    else if (fmt === 'swatch') { hideFloatBar(); applyColor(btn.dataset.color); }
    else if (fmt === 'color') { hideFloatBar(); openColorPanel(); }
    else if (fmt === 'link') { hideFloatBar(); linkFromSelection(); }
    else if (fmt === 'clear') { hideFloatBar(); clearInlineFormat(); }
  });
  document.addEventListener('selectionchange', () => {
    clearTimeout(floatTimer);
    const sel = document.getSelection();
    if (!sel.rangeCount || sel.isCollapsed) { hideFloatBar(); return; }
    floatTimer = setTimeout(updateFloatBar, 120);
  });
  scrollEl.addEventListener('scroll', hideFloatBar);
  window.addEventListener('resize', hideFloatBar);
}

/* ---------- 编辑/预览滚动同步 ---------- */

let syncLock = false;
let syncUnlockTimer = 0;
function syncScroll(src, dst) {
  if (syncLock) return;
  syncLock = true;
  const ratio = src.scrollTop / Math.max(1, src.scrollHeight - src.clientHeight);
  dst.scrollTop = ratio * (dst.scrollHeight - dst.clientHeight);
  clearTimeout(syncUnlockTimer);
  syncUnlockTimer = setTimeout(() => { syncLock = false; }, 80);
}

/* ---------- PDF 导出 ---------- */

async function exportPdf() {
  if (exporting) return;
  if (!state.path) { toast('请先打开一个 Markdown 文件'); return; }
  exporting = true;
  const preset = state.exportPresets.pdf;
  toast('正在生成 PDF…');
  commitEditing();
  await flushEditRender();
  document.body.classList.toggle('print-mode', preset.theme !== 'current');
  document.body.classList.toggle('print-current', preset.theme === 'current');
  try {
    await rerenderMermaidForTheme(preset.theme === 'current' ? undefined : 'default');
    await document.fonts.ready;
    await Promise.all([...contentEl.querySelectorAll('img')].map((img) =>
      img.complete ? Promise.resolve() : new Promise((res) => {
        img.addEventListener('load', res, { once: true });
        img.addEventListener('error', res, { once: true });
      })
    ));
    const res = await api.exportPdf(preset);
    if (res && res.saved) toast(tf('exported', { name: api.basename(res.path) }));
  } catch (err) {
    console.error(err);
    toast('PDF 导出失败');
  } finally {
    document.body.classList.remove('print-mode', 'print-current');
    await rerenderMermaidForTheme();
    exporting = false;
  }
}

/* ---------- 长图导出 ---------- */

async function exportImage() {
  if (imaging) return;
  if (!state.path) { toast('请先打开一个 Markdown 文件'); return; }
  imaging = true;
  toast('正在生成长图…');
  commitEditing();
  await flushEditRender();
  document.body.classList.add('capture-mode');
  void document.body.offsetHeight;
  try {
    await document.fonts.ready;
    await Promise.all([...contentEl.querySelectorAll('img')].map((img) =>
      img.complete ? Promise.resolve() : new Promise((res) => {
        img.addEventListener('load', res, { once: true });
        img.addEventListener('error', res, { once: true });
      })
    ));
    const width = Math.max(1, document.documentElement.clientWidth);
    const fullHeight = Math.max(1, document.documentElement.scrollHeight);
    const preset = state.exportPresets.image;
    const outputWidth = Math.max(320, Number(preset.width) || width * 2);
    const scale = outputWidth / width;
    const segmentHeight = Math.max(1, Math.floor(16000 / scale));
    const segments = [];
    for (let y = 0; y < fullHeight; y += segmentHeight) {
      segments.push({ y, height: Math.min(segmentHeight, fullHeight - y) });
    }
    const res = await api.exportImage({
      width,
      fullHeight,
      outputWidth,
      format: preset.format === 'jpeg' ? 'jpeg' : 'png',
      quality: Number(preset.quality) || 0.92,
      segments,
    });
    if (res && res.saved) {
      const count = res.paths?.length || 1;
      toast(count > 1 ? tf('exportedImageParts', { count, name: api.basename(res.path) }) : tf('exported', { name: api.basename(res.path) }));
    } else if (res && res.error) {
      toast('长图导出失败：' + res.error);
    }
  } catch (err) {
    console.error(err);
    toast('长图导出失败');
  } finally {
    document.body.classList.remove('capture-mode');
    imaging = false;
  }
}

/* ---------- Pandoc 导出 ---------- */

async function exportPandoc(format) {
  if (exporting) return;
  if (!state.path) { toast(t('openFirst')); return; }
  const status = await api.pandocStatus();
  if (!status || !status.available) { toast(t('pandocUnavailable')); return; }
  exporting = true;
  toast(t('pandocGenerating'));
  try {
    const res = await api.exportPandoc(format);
    if (res && res.saved) toast(tf('exported', { name: api.basename(res.path) }));
    else if (res && res.error) toast(t('pandocFailedPrefix') + tUiText(res.error));
  } catch (err) {
    toast(t('pandocFailedPrefix') + (err && err.message || String(err)));
  } finally {
    exporting = false;
  }
}

/* ---------- HTML 导出 ---------- */

async function buildExportHtml({ bare = false, strategy = state.exportPresets.html.imageStrategy } = {}) {
  let css = '';
  if (!bare) {
    const fonts = await api.htmlAssets();
    css = [...document.styleSheets]
      .map((ss) => { try { return [...ss.cssRules].map((r) => r.cssText).join('\n'); } catch { return ''; } })
      .join('\n');
    css = css.replace(/url\((["']?)([^)"']+\.woff2)\1\)/g, (m, q, name) => {
      const key = name.split('/').pop();
      return fonts[key] ? `url(${fonts[key]})` : m;
    });
    const custom = document.getElementById('custom-theme')?.textContent || '';
    if (custom) css += '\n' + custom;
  }
  const clone = contentEl.cloneNode(true);
  clone.querySelectorAll('button, textarea.block-overlay').forEach((n) => n.remove());
  clone.querySelectorAll('.img-resize-wrap').forEach((n) => n.replaceWith(...n.childNodes));
  clone.querySelectorAll('[data-blk]').forEach((n) => {
    n.removeAttribute('data-blk');
    n.removeAttribute('data-src');
    n.removeAttribute('data-cfg');
  });
  clone.querySelectorAll('[data-mv-html]').forEach((n) => n.removeAttribute('data-mv-html'));
  clone.querySelectorAll('img[data-orig-src]').forEach((im) => im.setAttribute('src', im.dataset.origSrc));
  for (const im of clone.querySelectorAll('img')) {
    im.removeAttribute('data-orig-src');
    im.removeAttribute('draggable');
    im.removeAttribute('data-width');
    im.removeAttribute('data-height');
    im.removeAttribute('style');
    if (im.className === '') im.removeAttribute('class');
    if ((im.getAttribute('title') || '').startsWith('点击配置图片')) im.removeAttribute('title');
    const src = im.getAttribute('src') || '';
    if (strategy !== 'embed' || !src || /^(https?:|data:)/i.test(src)) continue;
    const abs = api.resolvePath(state.dir, src);
    const data = await api.imageData(abs);
    if (data) im.setAttribute('src', data);
  }
  clone.querySelectorAll('.blk-hover, .drop-target').forEach((n) => n.classList.remove('blk-hover', 'drop-target'));
  clone.removeAttribute('contenteditable');
  clone.className = 'markdown-body';
  const vars = document.documentElement.getAttribute('style') || '';
  const theme = document.documentElement.dataset.theme || 'light';
  const title = (state.name || 'MarkView').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const styleTag = bare ? '' : `<style>\n${css}\n</style>`;
  const bodyStyle = bare ? '' : ` style="${vars}"`;
  const articleStyle = bare ? '' : ' style="max-width:860px;margin:0 auto;padding:32px 24px"';
  return `<!doctype html>\n<html lang="${currentLanguage}" data-theme="${theme}">\n<head>\n<meta charset="utf-8">\n<title>${title}</title>\n${styleTag}\n</head>\n<body${bodyStyle}>\n<article class="markdown-body"${articleStyle}>\n${clone.innerHTML}\n</article>\n</body>\n</html>\n`;
}

async function exportHtml(bare = false) {
  if (exporting) return;
  if (!state.path) { toast('请先打开一个 Markdown 文件'); return; }
  exporting = true;
  toast('正在生成 HTML…');
  commitEditing();
  await flushEditRender();
  try {
    const strategy = state.exportPresets.html.imageStrategy;
    const html = await buildExportHtml({ bare, strategy });
    const res = await api.exportHtml(html, { imageStrategy: strategy });
    if (res && res.saved) toast(tf('exported', { name: api.basename(res.path) }));
    else if (res && res.error) toast('HTML 导出失败：' + res.error);
  } catch (err) {
    console.error(err);
    toast('HTML 导出失败');
  } finally {
    exporting = false;
  }
}

/* ---------- 提示 ---------- */

let toastHideTimer = null;
function dismissToast() {
  const el = $('#toast');
  clearTimeout(toastTimer);
  clearTimeout(toastHideTimer);
  el.classList.remove('show');
  el.hidden = true;
}

function toast(msg) {
  const t = $('#toast');
  clearTimeout(toastTimer);
  clearTimeout(toastHideTimer);
  t.textContent = msg;
  t.hidden = false;
  requestAnimationFrame(() => t.classList.add('show'));
  toastTimer = setTimeout(() => {
    t.classList.remove('show');
    toastHideTimer = setTimeout(() => { t.hidden = true; }, 250);
  }, 2600);
}

/* ---------- 文件事件 ---------- */

function onFileOpened(data) {
  if ((data.history || 'push') === 'push') recordNavigation(data.path);
  state.path = data.path;
  state.dir = data.dir;
  state.name = data.name;
  $('#file-title').textContent = data.name;
  $('#file-title').title = data.path;
  $('#stat-file').textContent = data.path;
  $('#stat-file').title = data.path;
  welcomeEl.hidden = true;
  contentEl.hidden = false;
  document.body.classList.remove('no-file');
  undoStack.length = 0;
  redoStack.length = 0;
  state.dirty = false;
  state.saveFailed = false;
  if (state.edit) editor.value = data.content;
  updateSaveStatus();
  updateFavoriteButton();
  refreshTreeActive();
  renderMarkdown(data.content, { preserve: false }).then(() => {
    renderFavorites();
    if (data.line) jumpToLine(data.line);
  });
}

/* ---------- 事件绑定 ---------- */

function bindToolbar() {
  $('#btn-sidebar').addEventListener('click', () => applySidebar(!state.sidebar, true));
  $('#tab-toc').addEventListener('click', () => setSidebarTab('toc'));
  $('#tab-files').addEventListener('click', () => setSidebarTab('files'));
  $('#tab-articles').addEventListener('click', () => setSidebarTab('articles'));
  $('#tab-search').addEventListener('click', () => setSidebarTab('search'));
  $('#btn-open').addEventListener('click', () => api.openDialog());
  $('#btn-nav-back').addEventListener('click', () => navigateHistory(-1));
  $('#btn-nav-forward').addEventListener('click', () => navigateHistory(1));
  $('#btn-favorite').addEventListener('click', toggleFavorite);
  $('#btn-theme').addEventListener('click', () => {
    const next = THEMES[(THEMES.indexOf(state.theme) + 1) % THEMES.length];
    applyTheme(next, true);
  });
  $('#btn-pdf').addEventListener('click', exportPdf);
  $('#btn-image').addEventListener('click', exportImage);
  $('#btn-edit').addEventListener('click', () => toggleEdit(!state.edit));
  $('#btn-wide').addEventListener('click', () => applyWide(!state.wide, true));
  $('#btn-welcome-open').addEventListener('click', () => api.openDialog());
  $('#btn-welcome-new').addEventListener('click', createNewFile);
  $('#btn-sample').addEventListener('click', async () => api.openPath(await api.samplePath()));
  $('#btn-clear-recent').addEventListener('click', async () => {
    const ok = await api.confirm({
      title: t('clearRecentTitle'),
      message: t('clearRecentConfirm'),
      buttons: [t('clear'), t('cancel')],
      defaultId: 1,
      cancelId: 1,
    });
    if (!ok) return;
    await api.setConfig({ recent: [], lastFile: null });
    renderRecent([]);
  });
  $('#btn-zoom-in').addEventListener('click', () => zoomBy(0.5));
  $('#btn-zoom-out').addEventListener('click', () => zoomBy(-0.5));
  $('#zoom-level').addEventListener('click', () => api.setZoom(0));
}

function bindScroll() {
  let ticking = false;
  scrollEl.addEventListener('scroll', () => {
    closeContextMenu();
    if (state.edit) syncScroll(scrollEl, editor);
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      updateActiveHeading();
      updateProgress();
      ticking = false;
    });
  });
  scrollEl.addEventListener('wheel', (e) => {
    if (e.ctrlKey) {
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 0.5 : -0.5);
    }
  }, { passive: false });
}

function bindKeys() {
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && contextMenu) {
      e.preventDefault();
      e.stopPropagation();
      closeContextMenu();
    }
  }, true);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!lightbox.hidden) closeLightbox();
      else if (contextMenu) closeContextMenu();
      else if (tableMenu) closeTableMenu();
      else if (closeTopModal()) return;
      else if (!floatBar.hidden) hideFloatBar();
      else if (searchOpen) closeSearch();
    } else if (e.altKey && e.key === 'ArrowLeft') {
      e.preventDefault();
      navigateHistory(-1);
    } else if (e.altKey && e.key === 'ArrowRight') {
      e.preventDefault();
      navigateHistory(1);
    } else if (e.key === 'Tab') {
      const card = topModalCard();
      if (!card) return;
      const f = [...card.querySelectorAll('button, input, select, textarea, [tabindex]:not([tabindex="-1"])')]
        .filter((n) => !n.disabled && n.offsetParent !== null);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === -1 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
    }
  });
  $('#toast').addEventListener('click', dismissToast);
}

function bindIpc() {
  api.on('file:opened', onFileOpened);
  api.on('file:changed', (data) => {
    if (!state.path) return;
    if (data.content === state.raw) return;
    if (state.pendingMutation || state.dirty || (state.edit && document.activeElement === editor)) {
      const now = Date.now();
      if (now - (state.externalNoticeAt || 0) > 3000) {
        state.externalNoticeAt = now;
        toast(t('externalChangeNotice'));
      }
      return;
    }
    if (state.edit) editor.value = data.content;
    renderMarkdown(data.content, { preserve: true });
  });
  window.addEventListener('beforeunload', () => {
    if (!state.path) return;
    try {
      if (state.edit) {
        state.raw = editor.value;
      } else {
        clearTimeout(liveTimer);
        const next = serializeDoc(contentEl);
        if (next) state.raw = next;
      }
      if (state.dirty) {
        const res = api.saveFileSync(state.raw);
        if (res && res.saved) state.dirty = false;
      }
    } catch {}
  });
  api.on('theme:set', (t) => applyTheme(t, true));
  api.on('font:set', (f) => applyFont(f, true));
  api.on('spellcheck:set', (v) => applySpellcheck(v));
  api.on('language:set', (v) => applyLanguage(v));
  api.on('direction:set', (v) => applyDirection(v));
  api.on('customCss:set', (v) => applyCustomCss(v));
  api.on('customCss:reload', () => api.reloadCustomCss());
  api.on('zoom:changed', (level) => { state.zoom = level; updateZoomLabel(); });
  api.on('menu:find', openSearch);
  api.on('menu:toggle-sidebar', () => applySidebar(!state.sidebar, true));
  api.on('menu:toggle-edit', () => toggleEdit(!state.edit));
  api.on('menu:favorite', toggleFavorite);
  api.on('wide:set', (v) => applyWide(v, false));
  api.on('focus:set', (v) => applyFocusMode(v, false));
  api.on('typewriter:set', (v) => applyTypewriter(v, false));
  api.on('menu:save', saveCurrent);
  api.on('menu:new', createNewFile);
  api.on('menu:save-as', saveFileAs);
  api.on('menu:undo', undo);
  api.on('menu:redo', redo);
  api.on('menu:insert', insertSnippet);
  api.on('menu:typography', openTypoPanel);
  api.on('menu:export-settings', openExportSettings);
  api.on('menu:batch-export', openExportSettings);
  api.on('batch:progress', (data) => {
    const progress = $('#batch-progress');
    progress.hidden = false;
    progress.textContent = tf('batchProgress', { current: data.current || 0, total: data.total || 0, name: data.name || '' });
  });
  api.on('menu:check-update', checkUpdate);
  api.on('menu:history', openHistoryDialog);
  api.on('menu:integration-settings', openIntegrationSettings);
  api.on('menu:copy-md', () => copySelectionAs('md'));
  api.on('menu:copy-html', () => copySelectionAs('html'));
  api.on('pdf:prepare', exportPdf);
  api.on('image:prepare', exportImage);
  api.on('html:prepare', () => exportHtml(false));
  api.on('html:prepare-bare', () => exportHtml(true));
  api.on('pandoc:export', exportPandoc);
  api.on('find:result', ({ active, total }) => {
    if (!state.edit) return;
    searchCount.textContent = total ? `${active}/${total}` : t('noMatches');
    searchCount.classList.toggle('no-match', !total);
    syncReplaceButtons();
  });
  api.on('recent:cleared', () => renderRecent([]));
  api.on('spell:context', (ctx) => {
    lastSpellContext = { ...(ctx || {}), at: Date.now() };
    const ws = spellWaiters.splice(0);
    for (const w of ws) w(lastSpellContext);
  });
}

/* ---------- 启动 ---------- */

function bindExportSettings() {
  $('#export-settings-save').addEventListener('click', saveExportSettings);
  $('#export-settings-cancel').addEventListener('click', closeExportSettings);
  $('#batch-export-start').addEventListener('click', startBatchExport);
  $('#export-modal').addEventListener('mousedown', (e) => {
    if (e.target.id === 'export-modal') closeExportSettings();
  });
}

if (BATCH_MODE) {
  window.batchRender = async (data) => {
    state.path = data.path;
    state.dir = data.dir;
    state.name = data.name;
    state.edit = false;
    editorWrap.hidden = true;
    welcomeEl.hidden = true;
    contentEl.hidden = false;
    document.body.classList.remove('no-file');
    await renderMarkdown(data.content, { preserve: false });
    return true;
  };
  window.batchReady = async () => {
    await document.fonts.ready;
    await Promise.all([...contentEl.querySelectorAll('img')].map((img) =>
      img.complete ? Promise.resolve() : new Promise((resolve) => {
        img.addEventListener('load', resolve, { once: true });
        img.addEventListener('error', resolve, { once: true });
      })
    ));
    return true;
  };
  window.batchExportHtml = (options = {}) => buildExportHtml({ strategy: options.imageStrategy || state.exportPresets.html.imageStrategy });
}

async function init() {
  window.addEventListener('error', (e) => console.error('window error:', e.message));
  window.addEventListener('unhandledrejection', (e) =>
    console.error('unhandled rejection:', (e.reason && e.reason.stack) || e.reason)
  );
  const cfg = await api.getConfig();
  state.favorites = Array.isArray(cfg.favorites) ? cfg.favorites : [];
  state.exportPresets = {
    pdf: { ...state.exportPresets.pdf, ...(cfg.exportPresets?.pdf || {}) },
    image: { ...state.exportPresets.image, ...(cfg.exportPresets?.image || {}) },
    html: { ...state.exportPresets.html, ...(cfg.exportPresets?.html || {}) },
  };
  renderFavorites();
  applyLanguage(await api.locale());
  applyCustomCss(await api.customCss());
  applyDirection(cfg.direction || 'auto');
  state.zoom = typeof cfg.zoom === 'number' ? cfg.zoom : 0;
  api.version().then((v) => { $('#welcome-version').textContent = v; });
  applyTheme(cfg.theme || 'light', false);
  applyFont(cfg.font || 'sans', false);
  applySpellcheck(cfg.spellcheck === true);
  applyWide(cfg.wide === true, false);
  applyFocusMode(cfg.focusMode === true, false);
  applyTypewriter(cfg.typewriterMode === true, false);
  applyTypography(cfg.typography, false);
  applySidebar(cfg.sidebar !== false, false);
  applySidebarWidth(cfg.sidebarWidth || DEFAULT_SIDEBAR_W, false);
  setSidebarTab(['files', 'articles', 'search'].includes(cfg.sidebarTab) ? cfg.sidebarTab : 'toc', false);
  updateZoomLabel();
  bindToolbar();
  bindSidebarResizer();
  bindSearch();
  bindGlobalSearch();
  bindLanguageObserver();
  bindScroll();
  bindDragDrop();
  bindKeys();
  bindContent();
  bindEditor();
  bindFloatBar();
  bindTypo();
  bindExportSettings();
  bindIpc();
  renderRecent(cfg.recent || []);
  document.body.classList.add('no-file');
  api.renderDone({ hasFile: false });
  if (BATCH_MODE) window.batchStatus = 'ready';
}

init();