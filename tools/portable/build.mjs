/**
 * The whole game in one file that opens with a double click, without installing or serving anything and without a connection.
 *
 *   node tools/portable/build.mjs [--out dist/11-METERS.html] [--check]
 *
 * A page opened from a folder may run scripts written inside it, but not load files beside it. So code, styles and fonts are written into the
 * page, and models and sound travel in it as text that answers in the place of `fetch`. `--check` opens the result from its folder in Chromium.
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2), at = args.indexOf('--out');
const out = path.resolve(ROOT, at < 0 ? 'dist/11-METERS.html' : args[at + 1]);
const TYPES = { '.webp': 'image/webp', '.png': 'image/png' };
/** Folders that the game asks for with `fetch`. */
const SERVED = ['models', 'audio'];

/** Answers for what the game asks by name, out of the text in the page. Runs before the game. */
function serveFromPage() {
  const online = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const name = String(input?.url ?? input).replace(/[?#].*$/, '').replace(/^\.\//, '');
    const held = document.querySelector(`script[data-file="${CSS.escape(name)}"]`);
    if (!held) return online(input, init);
    const text = atob(held.textContent), bytes = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
    return Promise.resolve(new Response(bytes, { headers: { 'content-length': String(bytes.length) } }));
  };
}

const base64 = (file) => readFileSync(file).toString('base64');
/** Code inside a page must not close its own tag. */
const inPage = (code) => code.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');

const work = mkdtempSync(path.join(tmpdir(), 'm11-portable-'));
try {
  await build({
    root: ROOT, logLevel: 'warn',
    build: {
      outDir: work, emptyOutDir: true, cssCodeSplit: false, assetsInlineLimit: () => true, modulePreload: false,
      rolldownOptions: { input: path.join(ROOT, 'index.html'), output: { codeSplitting: false } },
    },
    // One file: the split of the site is not wanted here.
    plugins: [{ name: 'm11-one-chunk', config: (c) => { c.build.rolldownOptions.input = path.join(ROOT, 'index.html'); c.build.rolldownOptions.output = {}; } }],
  });
  const assets = path.join(work, 'assets'), made = readdirSync(assets);
  const scripts = made.filter((f) => f.endsWith('.js') && !f.startsWith('lab')), styles = made.filter((f) => f.endsWith('.css'));
  if (scripts.length !== 1) throw new Error(`expected one script, got ${scripts.join(', ')}`);
  /** Pictures named in code and markup become part of them. */
  const pictures = (text) => text.replace(/\.\/(logos\/[\w.-]+)/g, (_, f) => `data:${TYPES[path.extname(f)]};base64,${base64(path.join(work, f))}`);
  const files = SERVED.flatMap((dir) => readdirSync(path.join(work, dir)).map((f) => `${dir}/${f}`))
    // The packed model is enough: every browser that runs the game can unpack it.
    .filter((f) => !f.endsWith('.glb'));
  const code = pictures(inPage(readFileSync(path.join(assets, scripts[0]), 'utf8')));
  const css = styles.map((f) => readFileSync(path.join(assets, f), 'utf8')).join('\n');
  const page = pictures(readFileSync(path.join(work, 'index.html'), 'utf8')
    .replace(/<script type="module"[^>]*><\/script>|<link rel="(?:modulepreload|stylesheet|preload)"[^>]*>|<meta property="og:image"[^>]*>/g, ''))
    .replace('</head>', () => `<style>${css}</style>\n</head>`)
    .replace('</body>', () => `${files.map((f) => `<script type="text/plain" data-file="${f}">${base64(path.join(work, f))}</script>`).join('\n')}
<script>(${inPage(serveFromPage.toString())})();</script>
<script type="module">${code}</script>
</body>`);
  const left = page.match(/(?:src|href)="\.\/[^"]+"|url\(\.?\/?(?:assets|fonts)[^)]*\)/g);
  if (left) throw new Error(`still outside the page: ${[...new Set(left)].slice(0, 5).join(', ')}`);
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, page);
  console.log(`${path.relative(ROOT, out)}: ${(statSync(out).size / 1e6).toFixed(1)} MB, ${files.length} files inside`);
} finally {
  rmSync(work, { recursive: true });
}

if (args.includes('--check')) {
  const { launch } = await import('../capture/harness.mjs');
  const browser = await launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, offline: true })).newPage(), problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('request', (r) => { if (!/^(?:data|blob):/.test(r.url()) && !r.url().startsWith(pathToFileURL(out).href)) problems.push(`asked for ${r.url().slice(0, 120)}`); });
  await page.goto(`${pathToFileURL(out).href}?skip=1&quality=low`);
  await page.waitForSelector('.menu-item.is-main', { timeout: 60_000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: out.replace(/\.html$/, '-title.png') });
  // Title, club, match.
  await page.keyboard.press('Enter', { delay: 60 });
  await page.waitForSelector('.teamselect', { timeout: 30_000 });
  await page.waitForTimeout(1500);
  await page.keyboard.press('Enter', { delay: 60 });
  await page.waitForSelector('.hud:not([hidden])', { timeout: 60_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: out.replace(/\.html$/, '-match.png') });
  await browser.close();
  console.log(problems.length ? `problems:\n${problems.join('\n')}` : 'opens from its folder, offline, without errors');
  process.exitCode = problems.length ? 1 : 0;
}
