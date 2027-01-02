/**
 * Lays titles, blades and logo over the filmed shots and writes the finished frames.
 *   node tools/trailer/compose.mjs --in DIR --out DIR [--part 1/3] [--at 12,40]
 */
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { launch, parseArgs, ROOT } from '../capture/harness.mjs';
import { BEAT, END, FINALE, FPS, HEIGHT, SHOTS, TITLES, WIDTH, WIPES } from './edit.mjs';

const a = parseArgs();
if (!a.in || !a.out) throw new Error('usage: compose.mjs --in DIR --out DIR');
mkdirSync(a.out, { recursive: true });
const data = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;
const font = (family, weight, style) => data(path.join(ROOT, `node_modules/@fontsource/${family}/files/${family}-latin-${weight}-${style}.woff2`), 'font/woff2');
const html = `<!doctype html><style>
@font-face{font-family:K;src:url(${font('kanit', 900, 'italic')})}
@font-face{font-family:B;src:url(${font('barlow-condensed', 600, 'normal')})}
*{margin:0;box-sizing:border-box}body{width:${WIDTH}px;height:${HEIGHT}px;overflow:hidden;background:#090B0D;position:relative}
#pic{position:absolute;inset:0;width:100%;height:100%}
#dark{position:absolute;inset:0;background:linear-gradient(#090B0D88,#090B0D66 30%,#090B0DF0 62%)}
#line{position:absolute;left:0;right:0;display:flex;justify-content:center;font:900 176px/1 K;white-space:nowrap;transform-origin:50% 50%}
#line span{flex:none;padding:16px 64px 6px 50px;color:#fff;position:relative}
#line i{position:absolute;inset:0;transform:skewX(-18deg);transform-origin:50% 50%;background:#090B0D}
#line b{position:relative;font-weight:900}
#line.lime i{background:#BEFF00}#line.lime b{color:#090B0D}
.blade{position:absolute;top:-10%;height:120%;transform:skewX(-18deg)}
#end{position:absolute;inset:0;text-align:center}
#logo{position:absolute;left:200px;top:740px;width:680px}
#tag{position:absolute;left:0;right:0;top:1320px;font:900 72px/1 K;color:#fff}
#studio{position:absolute;left:0;right:0;top:1430px;font:600 46px/1 B;letter-spacing:.42em;text-indent:.42em;color:#BEFF00}
</style><img id=pic><div id=dark></div><div id=line><span><i></i><b></b></span></div>
<div id=end><img id=logo src="${data(path.join(ROOT, 'public/logos/11meters.webp'), 'image/webp')}"><div id=tag>THE FEELING IS BACK.</div><div id=studio>T33 STUDIOS</div></div>
<div class=blade id=w1 style="width:85%;background:#BEFF00"></div><div class=blade id=w2 style="width:30%;background:#fff"></div>`;

const browser = await launch(), page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
const total = Math.round(END * FPS), [part, parts] = (a.part ?? '1/1').split('/').map(Number);
const frames = a.at ? String(a.at).split(',').map(Number) : Array.from({ length: total }, (_, i) => i).filter((i) => Math.floor((i * parts) / total) === part - 1);
for (const n of frames) {
  const shot = SHOTS.find((s) => n >= s.from && n < s.to), t = n / FPS, beat = t / BEAT;
  const src = data(path.join(a.in, shot.name, `${String(n - shot.from).padStart(4, '0')}.jpg`), 'image/jpeg');
  const title = TITLES.find((x) => beat >= x.from && beat < x.to) ?? null;
  await page.evaluate(async ([s]) => {
    const $ = (id) => document.getElementById(id), out = (k) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
    const pic = $('pic');
    pic.src = s.src; await pic.decode();
    // Every cut lands with a small push, as the beat does.
    pic.style.transformOrigin = s.towards;
    pic.style.transform = `scale(${s.zoom * (1 + 0.035 * (1 - out(s.since / 0.3)))})`;
    const line = $('line');
    line.style.display = s.title ? 'flex' : 'none';
    if (s.title) {
      const k = out(s.in / 0.16), gone = out(1 - s.left / 0.1);
      line.className = s.title.lime ? 'lime' : '';
      line.querySelector('b').textContent = s.title.text;
      line.style.top = `${s.title.y - 99}px`;
      line.querySelector('i').style.clipPath = `inset(0 ${100 - 100 * k}% 0 ${100 * gone}%)`;
      line.querySelector('b').style.opacity = String(s.in < 0.05 ? 0 : 1 - gone);
      const room = 960 / line.querySelector('span').offsetWidth;
      line.style.transform = `translateX(${-40 * (1 - k)}px) scale(${Math.min(1, room) * (1 + 0.14 * (1 - out(s.in / 0.24)) + 0.012 * s.in)})`;
    }
    const e = s.end;
    $('dark').style.opacity = e < 0 ? 0 : out(e / 0.5);
    $('end').style.display = e < 0 ? 'none' : '';
    $('logo').style.opacity = out(e / 0.06); $('logo').style.transform = `scale(${1 + 0.5 * (1 - out((e - 0.02) / 0.3)) + 0.008 * e})`;
    for (const [id, at] of [['tag', s.tag], ['studio', s.studio]]) { $(id).style.opacity = out((e - at) / 0.2); $(id).style.transform = `translateY(${30 * (1 - out((e - at) / 0.35))}px)`; }
    // Out: the last half second falls to black with the chord.
    document.body.style.opacity = String(Math.min(1, s.rest / 0.5)); document.documentElement.style.background = '#090B0D';
    // The blade is over the middle of the picture at the cut.
    const k = s.wipe === null ? -1 : (s.wipe + 0.13) / 0.26;
    $('w1').style.display = $('w2').style.display = k <= 0 || k >= 1 ? 'none' : '';
    $('w1').style.left = `${-130 + 275 * k}%`; $('w2').style.left = `${-175 + 275 * k}%`;
  }, [{
    src, zoom: shot.zoom ?? 1, towards: shot.towards ?? '50% 50%', title, in: title ? t - title.from * BEAT : 0, left: title ? title.to * BEAT - t : 0, since: t - shot.from / FPS, end: t - FINALE.beat * BEAT, rest: END - t,
    tag: 2 * BEAT, studio: 4 * BEAT, wipe: WIPES.map((w) => t - w * BEAT).find((d) => d > -0.13 && d < 0.13) ?? null,
  }]);
  await page.screenshot({ path: path.join(a.out, `${String(n).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 97 });
}
await browser.close();
console.log(`${frames.length} frames of ${total} in ${a.out}`);
