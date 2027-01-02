/**
 * Pictures of the production build in a real WebKit, the engine of every browser on an iPhone. Chromium hides its faults:
 * the three blocks of the studio ident fell on one spot for months and no test saw it.
 *
 *   apt-get install webkit2gtk-driver xvfb && npm run build && node tools/capture/webkit.mjs [--out DIR] [--size 430x900] [--only ident,title]
 *     [--file dist/11-METERS.html]  the game in one file, opened from its folder
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, serve } from './harness.mjs';

const args = parseArgs();
const out = args.out ?? 'quality/captures/webkit';
const [width, height] = String(args.size ?? '430x900').split('x').map(Number);
const DISPLAY = `:${args.display ?? 97}`, PORT = Number(args.port ?? 4570);
const BROWSER = '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser';
const match = (more, stadium = 'caldera') => `await m.startMatch({home:m.club('caldera'),away:m.club('neon'),humans:['home'],firstShooter:'home',stadium:'${stadium}',seed:7});m.until('ready');m.advance(1,30);${more}`;
/** Every menu hangs from the title. */
const menu = (name) => `await m.goto('title');await wait(600);m.advance(.5,30);${name === 'title' ? '' : `await m.goto('${name}');`}m.advance(1.6,30)`;
/** What to do before each picture, with `m` the capture API. The ident goes first: it only exists before the title. */
const STEPS = {
  ident: 'm.advance(1.5,30)', title: menu('title'), teams: menu('teamselect'), customize: menu('customize'),
  tournament: menu('tournament'), training: menu('training'), settings: menu('settings'), credits: menu('credits'),
  aim: match(''), harbor: match('', 'harbor'), rooftop: match('', 'rooftop'), goal: match(`m.playKick({aim:[2.4,1.6],charge:.7,keeperDive:{x:-2.4,y:1,at:.1}});m.until('reaction');m.advance(.5,30)`),
  dive: match(`m.playKick({aim:[2.6,1.3],charge:.7,keeperDive:{x:2.6,y:1.3,at:.06}});m.until('reaction');m.advance(.1,30)`),
};

const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const children = [];
const start = (command, list, env = process.env) => { const c = spawn(command, list, { env, stdio: 'ignore' }); c.on('error', (e) => { console.error(`${command}: ${e.message}. Install webkit2gtk-driver and xvfb.`); process.exitCode = 1; }); children.push(c); };
const call = async (method, path, body) => {
  const { value } = await (await fetch(`http://127.0.0.1:${PORT}${path}`, { method, ...(body && { body: JSON.stringify(body) }) })).json();
  if (value?.error) throw new Error(`${value.error}: ${value.message}`);
  return value;
};

mkdirSync(out, { recursive: true });
const server = await serve({ port: Number(args.serve ?? 5470), built: true });
start('Xvfb', [DISPLAY, '-screen', '0', `${width + 80}x${height + 120}x24`, '+extension', 'GLX']);
await wait(1000);
start('WebKitWebDriver', [`--port=${PORT}`], { ...process.env, DISPLAY, GDK_BACKEND: 'x11', LIBGL_ALWAYS_SOFTWARE: '1' });
await wait(800);
let session = '';
try {
  const made = await call('POST', '/session', { capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: BROWSER, args: ['--automation'] } } } });
  session = `/session/${made.sessionId}`;
  await call('POST', `${session}/timeouts`, { script: 60000, pageLoad: 60000 });
  await call('POST', `${session}/window/rect`, { x: 0, y: 0, width, height });
  await call('POST', `${session}/url`, { url: `${args.file ? pathToFileURL(resolve(args.file)).href : server.url}?manual=1&quality=${args.quality ?? "low"}&seed=7` });
  const run = (code) => call('POST', `${session}/execute/async`, { script: `const end=arguments[0],wait=(ms)=>new Promise((r)=>setTimeout(r,ms));(async()=>{while(!window.__M11)await wait(50);const m=window.__M11;await m.ready;${code};return m.state().screen})().then(end,(e)=>end('FAILED '+e))`, args: [] });
  for (const [name, code] of Object.entries(STEPS)) {
    if (args.only && !String(args.only).split(',').includes(name)) continue;
    const screen = await run(code);
    writeFileSync(join(out, `${name}.png`), Buffer.from(await call('GET', `${session}/screenshot`), 'base64'));
    console.log(name, screen);
    if (String(screen).startsWith('FAILED')) process.exitCode = 1;
  }
} finally {
  if (session) await Promise.race([call('DELETE', session).catch(() => undefined), wait(2000)]);
  for (const c of children) c.kill();
  await server.close();
}
process.exit();
