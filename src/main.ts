import '@fontsource/kanit/800-italic.css';
import '@fontsource/kanit/900-italic.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import { createAudio } from './audio';
import { loadCharacterFactory, MODELS } from './characters';
import { App } from './core/App';
import type { QualityTier, ScreenId, Settings } from './core/contracts';
import { EventBus } from './core/EventBus';
import { browserStorage, SaveStore } from './core/SaveStore';
import { defaultSettings, settingsSlot } from './core/settings';
import { Assets } from './engine/Assets';
import { installCapture, type GpuLeftovers } from './engine/capture';
import { Loop } from './engine/Loop';
import { detectTier, isSoftwareGpu, QUALITY, refineTier } from './engine/quality';
import { Renderer } from './engine/Renderer';
import { World } from './engine/World';
import type { CharacterLibrary } from './engine/viewContracts';
import { createUi } from './ui';
import { ContextNotice } from './ui/contextNotice';

/** Frames drawn to measure the machine before the first menu. */
const BENCH_FRAMES = 8;

/** Longest the heavy part of the loading waits for the studio ident, in milliseconds: a hidden page does not play it. */
const IDENT_MAX = 8000;

/** Events that count as a user gesture for the audio policy of browsers. */
const GESTURES = ['pointerdown', 'keydown'] as const;

/** Options from the address bar; see ARCHITECTURE.md. */
interface BootFlags { manual: boolean; quality: QualityTier | null; seed: number | null; screen: ScreenId | null; skip: boolean }

function readFlags(search: string): BootFlags {
  const q = new URLSearchParams(search);
  const quality = q.get('quality');
  const seed = Number(q.get('seed') ?? NaN);
  return {
    manual: q.get('manual') === '1',
    quality: quality !== null && Object.hasOwn(QUALITY, quality) ? (quality as QualityTier) : null,
    seed: Number.isFinite(seed) ? Math.trunc(seed) : null,
    screen: q.get('screen') as ScreenId | null,
    skip: q.get('skip') === '1' || q.has('screen'),
  };
}

/** Show a plain message when the game cannot start at all. */
function fatal(message: string): void {
  const box = document.getElementById('boot');
  if (!box) return;
  box.hidden = false;
  box.dataset.state = 'error';
  box.querySelector('p')!.textContent = message;
}

/** Wire the whole game. Order matters: picture first, then assets, then menus. */
async function boot(): Promise<void> {
  const flags = readFlags(location.search);
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const uiRoot = document.getElementById('ui')!;
  const bus = new EventBus();
  const save = new SaveStore(browserStorage());
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stored = save.read(settingsSlot(() => defaultSettings(navigator.language, reducedMotion)));
  let settings: Readonly<Settings> = stored;
  bus.on('settings:change', (s) => { settings = s; });

  const renderer = new Renderer({
    canvas, keepBuffer: flags.manual,
    // The frames go on without drawing: the interface needs them to open its pause menu.
    onContextLost: () => { app.setPictureLost(true); notice.show(); },
    // Back to the pause menu, not into the middle of a kick.
    onContextRestored: () => { world.restoreContext(); app.setPictureLost(false); notice.hide(); },
  }, QUALITY.low);
  renderer.resize(canvas.clientWidth, canvas.clientHeight);
  const device = renderer.describeDevice();
  const guess = detectTier(device);
  const wanted = (): QualityTier => flags.quality ?? (settings.quality === 'auto' ? auto : settings.quality);
  let auto = guess;
  renderer.setQuality(QUALITY[wanted()]);

  const audio = createAudio(bus, () => settings);
  const world = new World({ renderer, surface: canvas, bus, audio, getSettings: () => settings, quality: QUALITY[wanted()], stadium: 'caldera', manual: flags.manual });
  const assets = new Assets();
  let seed = flags.seed ?? (Math.random() * 0x7fffffff) | 0;
  const app = new App({
    bus, world, audio, assets, save, lang: navigator.language, reducedMotion,
    viewport: () => ({ width: canvas.clientWidth, height: canvas.clientHeight }),
    nextSeed: () => seed++,
  });
  const loop = new Loop({
    manual: flags.manual,
    frame: (dt, rawDt, render) => {
      if (!covered) world.frame(dt, render);
      app.frame(dt);
      if (!covered) world.measure(rawDt);
    },
    visibility: (hidden) => { if (hidden) app.pause(); audio.setPaused(hidden || app.paused); },
  });
  const ident = flags.manual || flags.skip ? Promise.resolve() : new Promise<void>((done) => { bus.on('ui:studio-end', () => done()); setTimeout(done, IDENT_MAX); });
  // The stadium stands still behind the ident: its first frame bakes the crowd and compiles shaders, which freezes a phone for a moment.
  let covered = true;
  void ident.then(() => { covered = false; });
  const ui = createUi(uiRoot, app);
  const notice = new ContextNotice({ root: uiRoot, lang: () => settings.lang, reload: () => location.reload() });
  app.input.on('confirm', () => notice.confirm());
  // From here on the splash screen of the interface tells the story of the loading.
  document.getElementById('boot')!.hidden = true;

  const resize = (): void => { world.resize(canvas.clientWidth, canvas.clientHeight); if (flags.manual) loop.advance(0); };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  let players: CharacterLibrary | null = null;
  const useTier = (): void => {
    app.tier = wanted();
    if (world.tier === app.tier) return;
    // The high tier draws a detailed footballer that weaker ones never download.
    if (app.tier === 'high' && players && !players.refined) void players.refine().then(useTier);
    else world.setQuality(QUALITY[app.tier]);
  };
  useTier();
  bus.on('settings:change', useTier);
  const unlock = (): void => { void audio.unlock(); };
  for (const type of GESTURES) window.addEventListener(type, unlock, { once: true });
  // The last event a phone is sure to send before it throws the page away.
  const keep = (): void => app.keep();
  window.addEventListener('pagehide', keep);

  const ready = (async (): Promise<void> => {
    const base = import.meta.env.BASE_URL;
    const fine = app.tier === 'high';
    const files: [string, number][] = [[base + MODELS.light, 3], [`${base}models/clips.glb`, 2]];
    if (fine) files.push([base + MODELS.fine, 4]);
    for (const [, w] of files) assets.expect(w);
    assets.expect(3);
    loop.start();
    await Promise.all(files.map(([url, weight]) => assets.load({ label: url.split('/').pop()!, weight, run: (report) => (import.meta.env.PROD ? assets.prefetchModel(url, report) : assets.prefetch(url, report)) })));
    // Building the footballers and the shaders blocks the page: on a phone it tore the ident into jumps.
    await ident;
    const factory = await assets.load({ label: 'footballers', weight: 3, run: () => loadCharacterFactory(base, fine) });
    players = factory;
    assets.releaseFiles();
    world.setCharacters(factory);
    await world.warmUp();
    if (!flags.manual && !flags.quality && settings.quality === 'auto' && !isSoftwareGpu(device.gpu)) {
      auto = refineTier(guess, benchmark(world, renderer));
      useTier();
    }
    assets.complete();
    app.ready();
    if (flags.skip) await app.goto('title');
    if (flags.screen && flags.screen !== 'title') await app.goto(flags.screen);
  })();
  const dispose = (): GpuLeftovers => {
    observer.disconnect();
    for (const type of GESTURES) window.removeEventListener(type, unlock);
    window.removeEventListener('pagehide', keep);
    loop.dispose(); notice.dispose(); ui.dispose(); app.dispose(); world.dispose(); audio.dispose(); bus.clear();
    // Counted before the renderer goes: it frees whatever it still tracks and would hide every leak of the game.
    const { geometries, textures } = renderer.gl.info.memory;
    renderer.dispose();
    return { geometries, textures };
  };
  installCapture({ app, world, loop, renderer, ready, dispose });
  import.meta.hot?.dispose(() => { dispose(); });
  await ready;
}

/** Cost of real frames, GPU included, in milliseconds. */
function benchmark(world: World, renderer: Renderer): number {
  world.frame(0, true);
  renderer.finish();
  const times: number[] = [];
  for (let i = 0; i < BENCH_FRAMES; i++) {
    const t0 = performance.now();
    world.frame(0, true);
    renderer.finish();
    times.push(performance.now() - t0);
  }
  // The GPU of a phone is asleep when the game opens: what it can do is in its quick frames, not in the mean.
  return times.sort((a, b) => a - b)[Math.floor(BENCH_FRAMES / 4)]!;
}

boot().catch((e: unknown) => {
  console.error(e);
  fatal(/webgl/i.test(String(e)) ? 'This game needs WebGL 2. Update your browser or enable hardware acceleration.' : 'Loading failed. Check your connection and reload.');
});
