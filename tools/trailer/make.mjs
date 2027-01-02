/**
 * The whole trailer: films what is missing, lays the titles, mixes the sound and joins it all in one file for Instagram (1080x1920, H.264, AAC).
 *   node tools/trailer/make.mjs --out dist/trailer [--python python3] [--song public/audio/music_champion.mp3]
 * Without a graphics card it takes about half an hour: every frame is drawn at full size. Three shots are filmed at a time.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { parseArgs, ROOT } from '../capture/harness.mjs';
import { FPS, SHOTS } from './edit.mjs';

const a = parseArgs(), out = path.resolve(String(a.out ?? path.join(ROOT, 'dist/trailer'))), here = path.join(ROOT, 'tools/trailer'), LANES = 3;
const run = (command, args) => new Promise((done, fail) => {
  spawn(command, args, { stdio: 'inherit' }).on('error', fail).on('exit', (code) => (code === 0 ? done() : fail(new Error(`${command} ${args[0]} ended with ${code}`))));
});
const lanes = Array.from({ length: LANES }, () => ({ work: 0, names: [] }));
for (const s of [...SHOTS].sort((x, y) => y.to - y.from - (x.to - x.from))) {
  const lane = lanes.reduce((x, y) => (y.work < x.work ? y : x));
  lane.work += s.to - s.from; lane.names.push(s.name);
}
const shots = path.join(out, 'shots'), frames = path.join(out, 'frames'), sound = path.join(out, 'sound.wav');
await Promise.all(lanes.map((l) => run('node', [path.join(here, 'record.mjs'), '--out', shots, '--only', l.names.join(',')])));
await Promise.all(lanes.map((_, i) => run('node', [path.join(here, 'compose.mjs'), '--in', shots, '--out', frames, '--part', `${i + 1}/${LANES}`])));
await run(String(a.python ?? 'python3'), [path.join(here, 'mix.py'), String(a.song ?? path.join(ROOT, 'public/audio/music_champion.mp3')), sound]);
await run('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(frames, '%04d.jpg'), '-i', sound, '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
  '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '17', '-maxrate', '20M', '-bufsize', '30M', '-g', String(FPS), '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
  '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-movflags', '+faststart', '-shortest', path.join(out, '11-METERS-trailer.mp4')]);
console.log(path.join(out, '11-METERS-trailer.mp4'));
