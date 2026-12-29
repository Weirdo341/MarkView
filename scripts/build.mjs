import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const watch = process.argv.includes('--watch');
const distDir = path.resolve(import.meta.dirname, '../dist');

// Electron/Chromium always supports WOFF2; drop KaTeX's legacy WOFF/TTF copies and their src() fallbacks to keep the app payload small.
function pruneLegacyFonts() {
  if (!fs.existsSync(distDir)) return;
  const cssPath = path.join(distDir, 'renderer.css');
  if (fs.existsSync(cssPath)) {
    const css = fs.readFileSync(cssPath, 'utf8');
    const next = css.replace(/,\s*url\((?:"|')?[^)]+\.(?:woff|ttf)(?:"|')?\)\s*format\((?:"|')[^"')]+(?:"|')\)/g, '');
    if (next !== css) fs.writeFileSync(cssPath, next, 'utf8');
  }
  for (const name of fs.readdirSync(distDir)) {
    if (/\.(woff|ttf)$/i.test(name)) fs.rmSync(path.join(distDir, name), { force: true });
  }
}

const prunePlugin = {
  name: 'prune-legacy-fonts',
  setup(build) {
    build.onEnd((result) => {
      if (!result.errors.length) pruneLegacyFonts();
    });
  },
};

const options = {
  entryPoints: ['src/renderer/renderer.js'],
  bundle: true,
  outfile: 'dist/renderer.js',
  platform: 'browser',
  target: 'chrome120',
  format: 'iife',
  minify: true,
  sourcemap: false,
  logLevel: 'info',
  loader: {
    '.woff': 'file',
    '.woff2': 'file',
    '.ttf': 'file',
    '.eot': 'file',
    '.svg': 'file',
  },
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  plugins: [prunePlugin],
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  console.log('watching for changes...');
} else {
  await esbuild.build(options);
}
