// MarkView 阅读模式编辑回归电池（外部 CDP 驱动，自启动 electron，不改产品代码）。
// 运行：node test/readedit-cdp.mjs [场景前缀]
// 依赖：node_modules/electron、scripts/build.mjs 已构建 dist/renderer.js。
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'test/output');
const FIX = path.join(OUT, 'readedit-fixture.md');
const ELECTRON = path.join(ROOT, 'node_modules/electron/dist/electron.exe');
const PORT = 9333;
const MAIN_PORT = 9229;

const FIXTURE = [
  '# 标题一',
  '',
  '第一段文字内容，用于测试选区与快捷键。',
  '',
  '格式**加粗**尾巴。',
  '',
  '- 列表甲项内容',
  '- 列表乙项内容',
  '',
  '## 标题二',
  '',
  '第二段文字。',
  '',
].join('\n');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function record(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ' :: ' + detail : ''}`);
}

let ws, msgId = 0; const pending = new Map();
let mws, mMsgId = 0; const mPending = new Map();
let mainReq = 'require';
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++msgId; pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error('timeout ' + method)); } }, 15000);
  });
}
function mainSend(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++mMsgId; mPending.set(id, { resolve, reject });
    mws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => { if (mPending.has(id)) { mPending.delete(id); reject(new Error('timeout main ' + method)); } }, 15000);
  });
}
async function ev(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('eval: ' + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}
async function mainEv(expression) {
  const r = await mainSend('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('main eval: ' + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}
const bw = () => `${mainReq}('electron').BrowserWindow.getAllWindows()[0].webContents`;
const menuInsert = (key) => mainEv(`${bw()}.send('menu:insert', ${JSON.stringify(key)}), true`);
const menuUndo = () => mainEv(`${bw()}.send('menu:undo'), true`);
const menuToggleEdit = () => mainEv(`${bw()}.send('menu:toggle-edit'), true`);
async function key(k, ctrl = false, text) {
  const base = { modifiers: ctrl ? 2 : 0, key: k.key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk };
  await send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', ...base, text });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
}
const ENTER = { key: 'Enter', code: 'Enter', vk: 13 };
const BACK = { key: 'Backspace', code: 'Backspace', vk: 8 };
async function typeChars(str) { for (const ch of str) await send('Input.insertText', { text: ch }); }

async function connect() {
  ws = null; mws = null;
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page' && t.url.includes('index.html'));
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
        ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.reject(new Error(d.error.message)) : p.resolve(d.result); } };
        await send('Runtime.enable');
        break;
      }
    } catch {}
    await sleep(300);
  }
  if (!ws) throw new Error('renderer CDP connect failed');
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${MAIN_PORT}/json/list`)).json();
      const node = list.find((t) => t.type === 'node');
      if (node) {
        mws = new WebSocket(node.webSocketDebuggerUrl);
        await new Promise((res, rej) => { mws.onopen = res; mws.onerror = rej; });
        mws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && mPending.has(d.id)) { const p = mPending.get(d.id); mPending.delete(d.id); d.error ? p.reject(new Error(d.error.message)) : p.resolve(d.result); } };
        await mainSend('Runtime.enable');
        const probe = await mainEv(`typeof require === 'function' ? 'require' : (process.mainModule && typeof process.mainModule.require === 'function' ? 'mainModule' : 'none')`);
        mainReq = probe === 'mainModule' ? 'process.mainModule.require' : 'require';
        return;
      }
    } catch {}
    await sleep(300);
  }
  throw new Error('main inspector connect failed');
}
async function waitReady() {
  for (let i = 0; i < 50; i++) {
    try { if (await ev(`!!document.querySelector('#content [data-blk]') && !document.body.classList.contains('no-file')`)) return; } catch {}
    await sleep(300);
  }
  throw new Error('app not ready');
}

const SNAP = `(() => {
  const c = document.getElementById('content'); const s = document.getSelection();
  const ae = s.anchorNode; const anchorEl = ae ? (ae.nodeType === 1 ? ae : ae.parentElement) : null;
  const blk = anchorEl && anchorEl.closest('[data-blk]');
  return {
    editMode: document.body.classList.contains('edit-mode'),
    children: [...c.children].slice(0, 10).map((el) => el.tagName + ':' + JSON.stringify(el.textContent.slice(0, 30))),
    sel: s.rangeCount ? { collapsed: s.isCollapsed, text: s.toString().slice(0, 30), anchorTag: anchorEl && anchorEl.tagName, offset: s.anchorOffset, blk: blk ? blk.dataset.blk : null } : null,
  };
})()`;
const fileNow = () => fs.readFileSync(FIX, 'utf8');
const selIn = (expr) => ev(`(() => { const c = document.getElementById('content'); c.focus(); ${expr} return document.getSelection().toString(); })()`);
const caretEndOfFirstP = `const tn = document.querySelector('#content p[data-blk]').firstChild; const r = document.createRange(); r.setStart(tn, tn.textContent.length); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`;

async function runScenario(name, fn) {
  fs.writeFileSync(FIX, FIXTURE, 'utf8');
  const child = spawn(ELECTRON, ['.', '--no-restore', '--background-test', `--remote-debugging-port=${PORT}`, `--inspect=${MAIN_PORT}`, FIX], { cwd: ROOT, stdio: 'ignore' });
  try {
    await connect(); await waitReady(); await sleep(400);
    await ev(`window.__errs = []; window.addEventListener('error', (e) => window.__errs.push(String(e.message))); true`);
    await fn();
  } catch (e) {
    record(name, false, 'ERROR ' + String(e && e.message || e));
  }
  try { ws && ws.close(); } catch {}
  try { mws && mws.close(); } catch {}
  ws = null; mws = null;
  try { execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
  await sleep(1200);
}

const scenarios = {
  async menu_bold_read_selection() {
    await selIn(`const tn = document.querySelector('#content p[data-blk]').firstChild; const r = document.createRange(); r.setStart(tn, 2); r.setEnd(tn, 6); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await menuInsert('bold'); await sleep(900);
    const f = fileNow(); const snap = await ev(SNAP);
    const ok = !snap.editMode && f.includes('第一**段文字内**容') && !f.includes('**加粗文字**');
    record('menu_bold_read_selection', ok, ok ? '' : `editMode=${snap.editMode} file=${JSON.stringify(f.slice(0, 80))}`);
    await menuUndo(); await sleep(800);
    const f2 = fileNow();
    record('menu_bold_read_selection_undo', f2 === FIXTURE, f2 === FIXTURE ? '' : JSON.stringify(f2.slice(0, 80)));
  },

  async menu_h1_read_selection() {
    await selIn(`const ps = document.querySelectorAll('#content p[data-blk]'); const tn = ps[ps.length - 1].firstChild; const r = document.createRange(); r.setStart(tn, 0); r.setEnd(tn, 5); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await menuInsert('h1'); await sleep(900);
    const f = fileNow(); const snap = await ev(SNAP);
    const ok = !snap.editMode && f.includes('# 第二段文字。') && !f.includes('# 标题\n');
    record('menu_h1_read_selection', ok, ok ? '' : `editMode=${snap.editMode} file=${JSON.stringify(f.slice(-60))}`);
  },

  async race_no_data_loss() {
    await selIn(caretEndOfFirstP);
    await send('Input.insertText', { text: '刚打的字' });
    await sleep(100);
    await menuInsert('bold'); await sleep(900);
    const f = fileNow();
    record('race_keeps_typing', f.includes('刚打的字'), f.includes('刚打的字') ? '' : JSON.stringify(f.slice(0, 70)));
    await menuUndo(); await sleep(800);
    const f2 = fileNow();
    record('race_undo_keeps_typing', f2.includes('刚打的字') && !f2.includes('**加粗文字**'), JSON.stringify(f2.slice(0, 70)));
  },

  async undo_caret_restore() {
    await selIn(caretEndOfFirstP);
    await send('Input.insertText', { text: 'XYZ' }); await sleep(600);
    await menuUndo(); await sleep(900);
    const snap = await ev(SNAP);
    const inBlock = snap.sel && snap.sel.blk !== null && snap.sel.anchorTag !== 'ARTICLE';
    record('undo_caret_in_block', inBlock, JSON.stringify(snap.sel));
    await send('Input.insertText', { text: 'Q' }); await sleep(700);
    const f = fileNow();
    record('undo_then_type_lands_correctly', f.includes('快捷键。Q') && f.includes('# 标题一') && !f.includes('# Q标题一'), JSON.stringify(f.slice(0, 50)));
  },

  async list_enter_split() {
    await selIn(`const li = document.querySelector('#content li'); const tn = li.firstChild.nodeType === 3 ? li.firstChild : li.childNodes[1]; const r = document.createRange(); r.setStart(tn, 4); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await key(ENTER, false, '\r'); await sleep(80);
    const early = await ev(`(() => { const ul = document.querySelector('#content ul'); return { lis: [...ul.children].map((li) => li.textContent), errs: window.__errs }; })()`);
    await sleep(800);
    const f = fileNow(); const snap = await ev(SNAP);
    const ok = f.includes('- 列表甲项\n- 内容') && !f.includes('- \n');
    record('list_enter_split', ok, JSON.stringify({ early, lines: f.split('\n').slice(6, 9), errs: await ev('window.__errs') }));
  },

  async heading_enter_above() {
    await selIn(`const h = document.querySelector('#content h1'); const tn = h.firstChild; const r = document.createRange(); r.setStart(tn, 0); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await key(ENTER, false, '\r'); await sleep(120);
    const early = await ev(SNAP);
    await send('Input.insertText', { text: '新标题' }); await sleep(800);
    const f = fileNow();
    const ok = !f.includes('新标题标题一') && f.includes('# 标题一') && f.indexOf('新标题') < f.indexOf('# 标题一');
    record('heading_enter_above', ok, `earlyCaret=${JSON.stringify(early.sel)} file=${JSON.stringify(f.slice(0, 50))}`);
  },

  async floatbar_bold_undo_caret() {
    await selIn(`const tn = document.querySelector('#content p[data-blk]').firstChild; const r = document.createRange(); r.setStart(tn, 2); r.setEnd(tn, 6); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await sleep(300);
    await ev(`document.querySelector('#float-bar button[data-fmt="bold"]').click(); true`); await sleep(800);
    await menuUndo(); await sleep(900);
    const snap = await ev(SNAP);
    const inBlock = snap.sel && snap.sel.anchorTag !== 'ARTICLE';
    record('floatbar_undo_caret_in_block', inBlock, JSON.stringify(snap.sel));
  },

  async menu_ul_on_paragraph() {
    await selIn(`const tn = document.querySelector('#content p[data-blk]').firstChild; const r = document.createRange(); r.setStart(tn, 3); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await menuInsert('ul'); await sleep(900);
    const f = fileNow(); const snap = await ev(SNAP);
    const ok = !snap.editMode && f.includes('- 第一段文字内容，用于测试选区与快捷键。');
    record('menu_ul_on_paragraph', ok, JSON.stringify(f.split('\n').slice(2, 5)));
  },

  async menu_quote_on_paragraph() {
    await selIn(`const tn = document.querySelector('#content p[data-blk]').firstChild; const r = document.createRange(); r.setStart(tn, 3); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await menuInsert('quote'); await sleep(900);
    const f = fileNow(); const snap = await ev(SNAP);
    const ok = !snap.editMode && f.includes('> 第一段文字内容，用于测试选区与快捷键。');
    record('menu_quote_on_paragraph', ok, JSON.stringify(f.split('\n').slice(2, 5)));
  },

  async menu_h1_on_list_item() {
    await selIn(`const li = document.querySelector('#content li'); const tn = li.firstChild.nodeType === 3 ? li.firstChild : li.childNodes[1]; const r = document.createRange(); r.setStart(tn, 2); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await menuInsert('h1'); await sleep(900);
    const f = fileNow(); const snap = await ev(SNAP);
    const ok = !snap.editMode && f.includes('# 列表甲项内容') && f.includes('- 列表乙项内容');
    record('menu_h1_on_list_item', ok, JSON.stringify(f.split('\n').slice(6, 11)));
  },

  async menu_ol_on_paragraph() {
    await selIn(`const tn = document.querySelector('#content p[data-blk]').firstChild; const r = document.createRange(); r.setStart(tn, 3); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await menuInsert('ol'); await sleep(900);
    const f = fileNow(); const snap = await ev(SNAP);
    const ok = !snap.editMode && f.includes('1. 第一段文字内容，用于测试选区与快捷键。');
    record('menu_ol_on_paragraph', ok, JSON.stringify(f.split('\n').slice(2, 5)));
  },

  async menu_task_on_paragraph() {
    await selIn(`const tn = document.querySelector('#content p[data-blk]').firstChild; const r = document.createRange(); r.setStart(tn, 3); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await menuInsert('task'); await sleep(900);
    const f = fileNow(); const snap = await ev(SNAP);
    const ok = !snap.editMode && f.includes('- [ ] 第一段文字内容，用于测试选区与快捷键。');
    record('menu_task_on_paragraph', ok, JSON.stringify(f.split('\n').slice(2, 5)));
  },

  async menu_ul_unwrap() {
    await selIn(`const li = document.querySelector('#content li'); const tn = li.firstChild.nodeType === 3 ? li.firstChild : li.childNodes[1]; const r = document.createRange(); r.setStart(tn, 2); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await menuInsert('ul'); await sleep(900);
    const f = fileNow(); const snap = await ev(SNAP);
    const ok = !snap.editMode && f.includes('列表甲项内容\n\n列表乙项内容') && !f.includes('- 列表甲项内容');
    record('menu_ul_unwrap', ok, JSON.stringify(f.split('\n').slice(6, 11)));
  },

  async menu_ol_on_ul() {
    await selIn(`const li = document.querySelector('#content li'); const tn = li.firstChild.nodeType === 3 ? li.firstChild : li.childNodes[1]; const r = document.createRange(); r.setStart(tn, 2); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await menuInsert('ol'); await sleep(900);
    const f = fileNow(); const snap = await ev(SNAP);
    const ok = !snap.editMode && f.includes('1. 列表甲项内容') && f.includes('2. 列表乙项内容');
    record('menu_ol_on_ul', ok, JSON.stringify(f.split('\n').slice(6, 10)));
  },

  async menu_task_on_ul() {
    await selIn(`const li = document.querySelector('#content li'); const tn = li.firstChild.nodeType === 3 ? li.firstChild : li.childNodes[1]; const r = document.createRange(); r.setStart(tn, 2); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await menuInsert('task'); await sleep(900);
    const f = fileNow(); const snap = await ev(SNAP);
    const ok = !snap.editMode && f.includes('- [ ] 列表甲项内容') && f.includes('- [ ] 列表乙项内容');
    record('menu_task_on_ul', ok, JSON.stringify(f.split('\n').slice(6, 10)));
  },

  async menu_quote_roundtrip() {
    await selIn(`const tn = document.querySelector('#content p[data-blk]').firstChild; const r = document.createRange(); r.setStart(tn, 3); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await menuInsert('quote'); await sleep(800);
    const quoted = fileNow();
    await selIn(`const bq = document.querySelector('#content blockquote'); const tn = bq.querySelector('p').firstChild; const r = document.createRange(); r.setStart(tn, 3); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await menuInsert('quote'); await sleep(800);
    const f = fileNow(); const snap = await ev(SNAP);
    const ok = quoted.includes('> 第一段') && !snap.editMode && f.includes('第一段文字内容，用于测试选区与快捷键。') && !f.includes('> 第一段');
    record('menu_quote_roundtrip', ok, JSON.stringify({ quoted: quoted.split('\n')[2], back: f.split('\n').slice(2, 4) }));
  },

  async menu_hr_read() {
    await selIn(caretEndOfFirstP);
    await menuInsert('hr'); await sleep(900);
    const f = fileNow(); const snap = await ev(SNAP);
    const ok = !snap.editMode && f.includes('快捷键。\n\n---\n\n格式');
    record('menu_hr_read', ok, JSON.stringify(f.split('\n').slice(2, 8)));
  },

  async menu_codeblock_read() {
    await selIn(caretEndOfFirstP);
    await menuInsert('codeblock'); await sleep(900);
    const f = fileNow(); const snap = await ev(SNAP);
    const ok = !snap.editMode && f.includes('```language\n代码\n```') && f.includes('快捷键。\n\n```');
    record('menu_codeblock_read', ok, JSON.stringify(f.split('\n').slice(2, 9)));
  },

  async menu_table_read() {
    await selIn(caretEndOfFirstP);
    await menuInsert('table'); await sleep(900);
    const f = fileNow(); const snap = await ev(SNAP);
    const ok = !snap.editMode && f.includes('| 列1 | 列2 | 列3 |') && f.includes('快捷键。\n\n| 列1');
    record('menu_table_read', ok, JSON.stringify(f.split('\n').slice(2, 9)));
  },

  async menu_math_read() {
    await selIn(caretEndOfFirstP);
    await menuInsert('math'); await sleep(900);
    const f = fileNow(); const snap = await ev(SNAP);
    const ok = !snap.editMode && f.includes('$$\nE = mc^2\n$$');
    record('menu_math_read', ok, JSON.stringify(f.split('\n').slice(2, 9)));
  },

  async backspace_heading_start() {
    await selIn(`const h = document.querySelector('#content h2'); const tn = h.firstChild; const r = document.createRange(); r.setStart(tn, 0); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await key(BACK); await sleep(800);
    const f = fileNow();
    const ok = !f.includes('## 标题二') && f.includes('标题二') && f.includes('第二段文字。') && !f.includes('列表乙项内容标题二');
    record('backspace_heading_start', ok, JSON.stringify(f.split('\n').slice(6, 13)));
  },

  async backspace_list_start() {
    await selIn(`const li = document.querySelector('#content li'); const tn = li.firstChild.nodeType === 3 ? li.firstChild : li.childNodes[1]; const r = document.createRange(); r.setStart(tn, 0); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await key(BACK); await sleep(800);
    const f = fileNow();
    const ok = f.includes('格式**加粗**尾巴。\n\n列表甲项内容') && f.includes('- 列表乙项内容') && !f.includes('- 列表甲项内容');
    record('backspace_list_start', ok, JSON.stringify(f.split('\n').slice(4, 11)));
  },

  async enter_end_heading() {
    await selIn(`const h = document.querySelector('#content h1'); const tn = h.firstChild; const r = document.createRange(); r.setStart(tn, tn.textContent.length); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await key(ENTER, false, '\r'); await sleep(120);
    await send('Input.insertText', { text: 'X' }); await sleep(800);
    const f = fileNow();
    const ok = f.includes('# 标题一\n\nX') && !f.includes('# X') && !f.includes('标题一X');
    record('enter_end_heading', ok, JSON.stringify(f.split('\n').slice(0, 6)));
  },

  async type_inline_markdown() {
    await selIn(caretEndOfFirstP);
    await send('Input.insertText', { text: ' **测试**' }); await sleep(800);
    const f = fileNow();
    const ok = f.includes('**测试**') && !f.includes('\\*\\*测试');
    record('type_inline_markdown', ok, JSON.stringify(f.split('\n')[2]));
  },

  async type_inline_patterns() {
    await selIn(caretEndOfFirstP);
    await typeChars(' **粗** *斜* `码` ~~删~~ ==高== ++下++ [链](https://x.com) $E=mc^2$');
    await sleep(900);
    const f = fileNow();
    const ok = f.includes('**粗**') && f.includes('*斜*') && f.includes('`码`') && f.includes('~~删~~') && f.includes('==高==') && f.includes('++下++') && f.includes('[链](https://x.com)') && f.includes('$E=mc^2$') && !f.includes('\\*\\*粗') && !f.includes('\\[链\\]');
    record('type_inline_patterns', ok, JSON.stringify(f.split('\n')[2]));
  },

  async type_image_markdown() {
    await selIn(caretEndOfFirstP);
    await typeChars(' ![图](data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7)');
    await sleep(900);
    const f = fileNow();
    const ok = f.includes('![图](data:image/gif;base64,') && !f.includes('\\!\\[图\\]');
    record('type_image_markdown', ok, JSON.stringify(f.split('\n')[2].slice(0, 70)));
  },

  async type_hr_block() {
    await selIn(`const ps = document.querySelectorAll('#content p[data-blk]'); const tn = ps[ps.length - 1].firstChild; const r = document.createRange(); r.setStart(tn, tn.textContent.length); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await key(ENTER, false, '\r'); await sleep(120);
    await send('Input.insertText', { text: '---' }); await sleep(120);
    await key(ENTER, false, '\r'); await sleep(800);
    const f = fileNow();
    const ok = /\n---\n/.test(f) && !f.includes('\\-\\-\\-');
    record('type_hr_block', ok, JSON.stringify(f.split('\n').slice(-6)));
  },

  async click_below_content() {
    const pt = await ev(`(() => { const c = document.getElementById('content'); const r = c.getBoundingClientRect(); const last = c.lastElementChild.getBoundingClientRect(); return { x: Math.round(r.left + 60), y: Math.round(last.bottom + 40) }; })()`);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
    await sleep(200);
    const caret = await ev(`(() => { const s = document.getSelection(); const ae = s.anchorNode; const el = ae && (ae.nodeType === 1 ? ae : ae.parentElement); return { tag: el && el.tagName, blk: el && el.closest('[data-blk]') ? el.closest('[data-blk]').dataset.blk : null, active: document.activeElement.id }; })()`);
    await send('Input.insertText', { text: 'Z' }); await sleep(700);
    const f = fileNow();
    const ok = f.includes('第二段文字。\n\nZ');
    record('click_below_content', ok, JSON.stringify({ caret, tail: f.split('\n').slice(-4) }));
  },

  async paragraph_mid_enter_format() {
    await selIn(`const ps = document.querySelectorAll('#content p[data-blk]'); const p = ps[1]; const tn = p.firstChild; const r = document.createRange(); r.setStart(tn, tn.textContent.length); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);`);
    await key(ENTER, false, '\r'); await sleep(80);
    const early = await ev(`(() => { const c = document.getElementById('content'); const s = document.getSelection(); const ae = s.anchorNode; return { blocks: [...c.children].slice(0, 6).map((el) => el.tagName + ':' + el.innerHTML.slice(0, 40)), anchor: ae && (ae.nodeType === 3 ? 'text:' + ae.textContent : ae.tagName), offset: s.anchorOffset, errs: window.__errs }; })()`);
    await send('Input.insertText', { text: 'X' }); await sleep(800);
    const f = fileNow();
    const ok = f.includes('格式\n\n') && f.includes('加粗**尾巴。') && !f.includes('格式**加粗**尾巴。') && !/格式.?X/.test(f);
    record('paragraph_mid_enter_format', ok, JSON.stringify({ early, lines: f.split('\n').slice(2, 8) }));
  },

  async paragraph_enter_regression() {
    await selIn(caretEndOfFirstP);
    await key(ENTER, false, '\r'); await sleep(80);
    const early = await ev(`(() => { const c = document.getElementById('content'); return { blocks: [...c.children].slice(0, 5).map((el) => el.tagName + '#' + el.dataset.blk + ':' + el.innerHTML.slice(0, 30)), errs: window.__errs }; })()`);
    await send('Input.insertText', { text: '新段落' }); await sleep(800);
    const f = fileNow();
    const post = await ev(`(() => { const c = document.getElementById('content'); return [...c.children].slice(0, 5).map((el) => el.tagName + '#' + el.dataset.blk + ':' + el.textContent.slice(0, 24)); })()`);
    record('paragraph_enter_regression', f.includes('快捷键。\n\n新段落\n\n格式'), JSON.stringify({ early, post, head: f.slice(0, 70) }));
  },
};

fs.mkdirSync(OUT, { recursive: true });
const only = process.argv[2];
for (const [name, fn] of Object.entries(scenarios)) {
  if (only && !name.startsWith(only)) continue;
  await runScenario(name, fn);
}
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length ? 1 : 0);