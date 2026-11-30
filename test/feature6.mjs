import fs from 'node:fs';
import path from 'node:path';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(win, expression, timeout = 5000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (await win.webContents.executeJavaScript(expression)) return true;
    await sleep(50);
  }
  return false;
}

async function openFile(win, file) {
  await win.webContents.executeJavaScript(`window.api.openPath(${JSON.stringify(file)})`);
  return waitFor(win, `document.getElementById('file-title')?.textContent === ${JSON.stringify(path.basename(file))}`);
}

async function waitForFile(file, timeout = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (fs.existsSync(file) && fs.statSync(file).size > 0) return true;
    await sleep(50);
  }
  return false;
}

export async function runFeature6Tests({ win, group, outputDir, folderOpens, setPdfTarget, setImgTarget, setHtmlTarget, setBatchDir, setBatchCancel }) {
  const results = {};
  const check = (name, value) => { results[name] = Boolean(value); };
  const root = path.join(outputDir, `feature6-${group}-${Date.now()}`);
  fs.mkdirSync(root, { recursive: true });
  const a = path.join(root, 'alpha.md');
  const b = path.join(root, 'beta.md');
  fs.writeFileSync(a, '# Alpha\n\nnavigation-a\n');
  fs.writeFileSync(b, '# Beta\n\nnavigation-b\n');

  if (group === 'nav') {
    check('openA', await openFile(win, a));
    check('openB', await openFile(win, b));
    check('backButton', await win.webContents.executeJavaScript(`!!document.getElementById('btn-nav-back')`));
    if (results.backButton) {
      await win.webContents.executeJavaScript(`document.getElementById('btn-nav-back').click()`);
      check('backOpensA', await waitFor(win, `document.getElementById('file-title')?.textContent === 'alpha.md'`));
      await win.webContents.executeJavaScript(`document.getElementById('btn-nav-forward').click()`);
      check('forwardOpensB', await waitFor(win, `document.getElementById('file-title')?.textContent === 'beta.md'`));
    }
    await win.webContents.executeJavaScript(`document.getElementById('btn-favorite')?.click()`);
    await sleep(150);
    const favorites = await win.webContents.executeJavaScript(`(async () => (await window.api.getConfig()).favorites || [])()`);
    check('favoritePersisted', favorites.includes(b));
    await win.webContents.executeJavaScript(`document.getElementById('tab-files').click()`);
    await sleep(150);
    check('favoriteListed', await win.webContents.executeJavaScript(`document.getElementById('favorite-list')?.textContent.includes('beta.md')`));
    const { Menu } = await import('electron');
    const item = Menu.getApplicationMenu()?.getMenuItemById('open-containing-folder');
    check('folderMenuItem', Boolean(item));
    if (item) {
      item.click();
      check('folderOpened', folderOpens.includes(b));
    }
  } else if (group === 'smart') {
    fs.writeFileSync(a, 'prefix\n\n- first\n');
    check('openA', await openFile(win, a));
    const source = await win.webContents.executeJavaScript(`(() => {
      document.getElementById('btn-edit').click();
      const editor = document.getElementById('editor');
      const set = (value, start = value.length, end = start) => {
        editor.value = value;
        editor.setSelectionRange(start, end);
        editor.dispatchEvent(new Event('input', { bubbles: true }));
      };
      const key = (name, options = {}) => editor.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...options }));
      set('');
      key('*');
      const autoPair = editor.value;
      set('bold', 0, 4);
      key('*');
      const wrapSelection = editor.value;
      set('- first');
      key('Enter');
      const continueList = editor.value;
      set('- ');
      key('Enter');
      const exitEmptyList = editor.value;
      set('- item', 2);
      key('Tab');
      const indent = editor.value;
      set('  - item', 4);
      key('Tab', { shiftKey: true });
      const outdent = editor.value;
      set('- a\\n- b', 2, 7);
      key('Tab');
      const multiIndent = { value: editor.value, start: editor.selectionStart, end: editor.selectionEnd };
      return { autoPair, wrapSelection, continueList, exitEmptyList, indent, outdent, multiIndent };
    })()`);
    check('sourceAutoPair', source.autoPair === '**');
    check('sourceWrapSelection', source.wrapSelection === '*bold*');
    check('sourceListContinuation', source.continueList === '- first\n- ');
    check('sourceEmptyListExit', source.exitEmptyList === '');
    check('sourceTabIndent', source.indent === '  - item');
    check('sourceShiftTabOutdent', source.outdent === '- item');
    check('sourceMultiLineTabSelection', source.multiIndent.value === '  - a\n  - b' && source.multiIndent.start === 4 && source.multiIndent.end === 11);
    await win.webContents.executeJavaScript(`window.api.openPath(${JSON.stringify(a)})`);
    await waitFor(win, `document.querySelector('#content')?.textContent.includes('prefix')`);
    await win.webContents.executeJavaScript(`document.getElementById('btn-edit').click()`);
    await sleep(350);
    const read = await win.webContents.executeJavaScript(`(() => {
      const content = document.getElementById('content');
      const p = content.querySelector('p[data-blk]');
      p.textContent = '#';
      const range = document.createRange();
      range.selectNodeContents(p);
      range.collapse(false);
      const sel = document.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      p.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: ' ', bubbles: true, cancelable: true }));
      const heading = !!content.querySelector('h1[data-blk]');
      const li = content.querySelector('li');
      const text = li.firstChild;
      const caret = document.createRange();
      caret.selectNodeContents(li);
      caret.collapse(false);
      sel.removeAllRanges();
      sel.addRange(caret);
      li.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      return { heading, listItems: content.querySelectorAll('li').length };
    })()`);
    check('readHeadingPrefix', read.heading);
    check('readListContinuation', read.listItems === 2);
  } else if (group === 'export') {
    const assets = path.join(root, 'assets');
    fs.mkdirSync(assets, { recursive: true });
    fs.writeFileSync(path.join(assets, 'pixel.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'));
    fs.writeFileSync(a, '# Alpha\n\n![pixel](assets/pixel.png)\n');
    fs.writeFileSync(b, '# Beta\n\nbatch body\n');
    check('openA', await openFile(win, a));
    const { Menu, nativeImage } = await import('electron');
    const settings = Menu.getApplicationMenu()?.getMenuItemById('export-settings');
    check('settingsMenu', Boolean(settings));
    if (settings) {
      settings.click();
      await waitFor(win, `!!document.querySelector('#export-modal:not([hidden])')`);
      await win.webContents.executeJavaScript(`(() => {
        document.getElementById('export-pdf-size').value = 'Letter';
        document.getElementById('export-pdf-margin').value = '0.5';
        document.getElementById('export-image-format').value = 'jpeg';
        document.getElementById('export-image-width').value = '900';
        document.getElementById('export-html-strategy').value = 'relative';
        document.getElementById('export-settings-save').click();
      })()`);
      await sleep(150);
    }
    const presets = await win.webContents.executeJavaScript(`(async () => (await window.api.getConfig()).exportPresets || {})()`);
    check('pdfPreset', presets.pdf?.pageSize === 'Letter' && Number(presets.pdf?.margin) === 0.5);
    check('imagePreset', presets.image?.format === 'jpeg' && Number(presets.image?.width) === 900);
    check('htmlPreset', presets.html?.imageStrategy === 'relative');

    const pdf = path.join(root, 'letter.pdf');
    setPdfTarget(pdf);
    win.webContents.send('pdf:prepare');
    check('pdfCreated', await waitForFile(pdf));
    if (results.pdfCreated) {
      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(pdf)) }).promise;
      const page = await doc.getPage(1);
      const viewport = page.getViewport({ scale: 1 });
      check('letterPageSize', Math.round(viewport.width) === 612 && Math.round(viewport.height) === 792);
    }

    const image = path.join(root, 'preview.jpg');
    await win.webContents.executeJavaScript(`(() => { window.__feature6OriginalRaf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; return true; })()`);
    setImgTarget(image);
    win.webContents.send('image:prepare');
    check('jpegCreated', await waitForFile(image, 30000));
    await win.webContents.executeJavaScript(`window.requestAnimationFrame = window.__feature6OriginalRaf; delete window.__feature6OriginalRaf;`);
    if (results.jpegCreated) {
      const bytes = fs.readFileSync(image);
      const size = nativeImage.createFromBuffer(bytes).getSize();
      check('jpegMagic', bytes[0] === 0xff && bytes[1] === 0xd8);
      check('imageWidth', size.width === 900);
    }

    const html = path.join(root, 'relative.html');
    setHtmlTarget(html);
    win.webContents.send('html:prepare');
    check('htmlCreated', await waitForFile(html));
    if (results.htmlCreated) {
      const text = fs.readFileSync(html, 'utf8');
      check('relativeHtmlImage', text.includes('src="assets/pixel.png"') && !text.includes('data:image/png;base64'));
    }

    const hasBatch = await win.webContents.executeJavaScript(`typeof window.api.batchExport === 'function'`);
    check('batchApi', hasBatch);
    if (hasBatch) {
      const out = path.join(root, 'batch');
      fs.mkdirSync(out, { recursive: true });
      fs.writeFileSync(path.join(out, 'alpha.html'), 'keep-existing');
      setBatchDir(out);
      const batchResult = await win.webContents.executeJavaScript(`window.api.batchExport(${JSON.stringify(root)}, 'html')`);
      check('batchAlphaPreserved', fs.readFileSync(path.join(out, 'alpha.html'), 'utf8') === 'keep-existing');
      check('batchBeta', fs.existsSync(path.join(out, 'beta.html')));
      check('batchConflictReported', Boolean(batchResult?.failed?.some((item) => item.path.endsWith('alpha.md'))));
      const pdfOut = path.join(root, 'batch-pdf');
      setBatchDir(pdfOut);
      await win.webContents.executeJavaScript(`window.api.batchExport(${JSON.stringify(root)}, 'pdf')`);
      check('batchPdfAlpha', fs.existsSync(path.join(pdfOut, 'alpha.pdf')));
      check('batchPdfBeta', fs.existsSync(path.join(pdfOut, 'beta.pdf')));
      Menu.getApplicationMenu()?.getMenuItemById('batch-export')?.click();
      await waitFor(win, `!!document.querySelector('#export-modal:not([hidden])')`);
      setBatchCancel(true);
      await win.webContents.executeJavaScript(`document.getElementById('batch-export-start').click()`);
      await sleep(250);
      const cancelText = await win.webContents.executeJavaScript(`document.getElementById('batch-progress').textContent`);
      check('batchCancelFeedback', cancelText.includes('已取消'));
    }
  } else if (group === 'search') {
    const beta = path.join(root, 'beta.md');
    const named = path.join(root, 'needle-name.md');
    fs.writeFileSync(a, '# Alpha\n\nfirst\nneedle-body\nlast\n');
    fs.writeFileSync(beta, '# Beta\n\nneedle-beta\n');
    fs.writeFileSync(named, '# Other\n\nno body match\n');
    check('openA', await openFile(win, a));
    const hasScope = await win.webContents.executeJavaScript(`!!document.getElementById('global-search-scope')`);
    check('scopeControl', hasScope);
    if (hasScope) {
      await win.webContents.executeJavaScript(`(() => {
        document.getElementById('tab-search').click();
        const scope = document.getElementById('global-search-scope');
        scope.value = 'folder';
        scope.dispatchEvent(new Event('change', { bubbles: true }));
        const input = document.getElementById('global-search-input');
        input.value = 'needle';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
      check('groupedResults', await waitFor(win, `document.querySelectorAll('#global-search-results .search-group').length >= 3`));
      check('filenameMatch', await win.webContents.executeJavaScript(`[...document.querySelectorAll('#global-search-results .search-result')].some((x) => x.dataset.kind === 'filename' && x.dataset.path.endsWith('needle-name.md'))`));
      const clicked = await win.webContents.executeJavaScript(`(() => {
        const row = [...document.querySelectorAll('#global-search-results .search-result')].find((x) => x.dataset.path.endsWith('beta.md') && Number(x.dataset.line) === 3);
        if (!row) return false;
        row.click();
        return true;
      })()`);
      check('resultClicked', clicked);
      check('jumpOpensBeta', await waitFor(win, `document.getElementById('file-title')?.textContent === 'beta.md'`));
      check('jumpHighlightsLine', await waitFor(win, `document.querySelector('#content .search-jump')?.textContent.includes('needle-beta')`));
      await win.webContents.executeJavaScript(`(() => {
        const scope = document.getElementById('global-search-scope');
        scope.value = 'document';
        scope.dispatchEvent(new Event('change', { bubbles: true }));
        const input = document.getElementById('global-search-input');
        input.value = 'needle-beta';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
      check('documentScope', await waitFor(win, `document.querySelectorAll('#global-search-results .search-result').length === 1`));
    }
    const canCancel = await win.webContents.executeJavaScript(`typeof window.api.cancelSearch === 'function'`);
    check('cancelApi', canCancel);
    if (canCancel) {
      const originalReaddir = fs.promises.readdir;
      const originalReadFile = fs.promises.readFile;
      let reads = 0;
      fs.promises.readdir = async (...args) => {
        if (args[0] === root) await sleep(80);
        return originalReaddir(...args);
      };
      fs.promises.readFile = async (...args) => {
        if (typeof args[0] === 'string' && args[0].startsWith(root) && args[0].endsWith('.md')) reads++;
        return originalReadFile(...args);
      };
      try {
        const pending = win.webContents.executeJavaScript(`window.api.searchFiles(${JSON.stringify(root)}, 'needle', { scope: 'folder', id: 'cancel-me' })`);
        await sleep(10);
        await win.webContents.executeJavaScript(`window.api.cancelSearch('cancel-me')`);
        const canceled = await pending;
        check('cancelStopsReads', Array.isArray(canceled) && canceled.length === 0 && reads === 0);
      } finally {
        fs.promises.readdir = originalReaddir;
        fs.promises.readFile = originalReadFile;
      }
    }
    const originalReadFile = fs.promises.readFile;
    const reads = [];
    fs.promises.readFile = async (...args) => {
      if (typeof args[0] === 'string' && args[0].startsWith(root) && args[0].endsWith('.md')) reads.push(path.basename(args[0]));
      return originalReadFile(...args);
    };
    try {
      await win.webContents.executeJavaScript(`window.api.searchFiles(${JSON.stringify(root)}, 'needle-beta', { scope: 'document', file: ${JSON.stringify(beta)} })`);
      check('documentScopeReadsOnlyCurrent', reads.length === 1 && reads[0] === 'beta.md');
    } finally {
      fs.promises.readFile = originalReadFile;
    }
  } else {
    throw new Error(`Unknown feature6 test group: ${group}`);
  }

  console.log('feature6 ' + group + ':', JSON.stringify(results));
  const failed = Object.entries(results).filter(([, value]) => !value).map(([name]) => name);
  if (failed.length) throw new Error(`${group} failed: ${failed.join(', ')}`);
}
