/**
 * Blind A/B protocol of QUALITY_LOOPS.md.
 *   create   npm run compare -- --a <image> --b <image> --topic <name> [--marks none|logo,hud,...] [--a-label text] [--b-label text]
 *   pending  npm run compare -- --topic <name> --pending "<why there is nothing to compare with>"
 *   verdict  npm run compare -- --verdict <id> --judge <n> --file verdict.json
 *   reveal   npm run compare -- --reveal <id>
 *   list     npm run compare -- --list
 * Judges only ever see `quality/comparisons/<id>/`. The mapping lives in `quality/sealed/`; its hash is published at creation
 * time, so it cannot be changed afterwards without being noticed.
 */
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { parseArgs, ROOT } from '../capture/harness.mjs';

const BASE = process.env.M11_COMPARE_ROOT ? path.resolve(process.env.M11_COMPARE_ROOT) : path.join(ROOT, 'quality');
const OPEN = path.join(BASE, 'comparisons');
const SEALED = path.join(BASE, 'sealed');
const MIN_VERDICTS = 3;
const CRITERIA = ['composition', 'readability', 'materials', 'lighting', 'character', 'polish'];
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

const sha = (data) => createHash('sha256').update(data).digest('hex');
const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));
const writeJson = (file, data) => writeFile(file, `${JSON.stringify(data, null, 2)}\n`);
/** Expected mistakes end with a message, not with a stack trace. */
class UsageError extends Error {}
const need = (ok, message) => { if (!ok) throw new UsageError(message); };

function folder(id) {
  need(typeof id === 'string' && /^[\w-]+$/.test(id), 'Missing or malformed comparison id.');
  const dir = path.join(OPEN, id);
  need(existsSync(path.join(dir, 'record.json')), `There is no comparison ${id}.`);
  return dir;
}

/** Re-encode both images at one size through a canvas: that drops every byte of metadata and equalises compression. */
async function normalise(files) {
  const urls = await Promise.all(files.map(async (f) => {
    const type = MIME[path.extname(f).toLowerCase()];
    need(type, `Unsupported image type: ${f}`);
    return `data:${type};base64,${(await readFile(f)).toString('base64')}`;
  }));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    return await page.evaluate(async (sources) => {
      const images = await Promise.all(sources.map(async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; }));
      const aspect = Math.min(...images.map((i) => i.width / i.height));
      const h = Math.min(...images.map((i) => (i.width / i.height > aspect ? i.height : i.width / aspect)));
      const height = Math.round(Math.min(h, 1080));
      const width = Math.round(height * aspect);
      const cut = (i, ctx, x, y) => {
        const wide = i.width / i.height > aspect;
        const sw = wide ? i.height * aspect : i.width, sh = wide ? i.height : i.width / aspect;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(i, (i.width - sw) / 2, (i.height - sh) / 2, sw, sh, x, y, width, height);
      };
      const canvas = (w, hh) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; return [c, c.getContext('2d')]; };
      const single = images.map((i) => { const [c, ctx] = canvas(width, height); cut(i, ctx, 0, 0); return c.toDataURL('image/png'); });
      const [sheet, ctx] = canvas(width * 2 + 24, height + 56);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, sheet.width, sheet.height);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 34px sans-serif';
      images.forEach((i, k) => { const x = k * (width + 24); ctx.fillText(k === 0 ? 'A' : 'B', x + width / 2 - 12, 40); cut(i, ctx, x, 56); });
      return { width, height, single, sheet: sheet.toDataURL('image/png') };
    }, urls);
  } finally { await browser.close(); }
}

const rubric = (topic) => `# Blind comparison: ${topic}

Two images of a stylised night football game, \`A.png\` and \`B.png\` (side by side in \`sheet.png\`). You do not know where they come from and must
not guess. Judge only what is visible.

Score both images on each criterion from 0 to 10: 0-4 unacceptable, 5 basic prototype, 6 works with visible defects, 7 competent indie,
8 premium indie, 9 outstanding commercial, 10 genre reference.

${CRITERIA.map((c) => `- ${c}`).join('\n')}

Answer with this JSON and nothing else:

\`\`\`json
{
  "winner": "A | B | tie",
  "confidence": 0.0,
  "scores": { "A": { ${CRITERIA.map((c) => `"${c}": 0`).join(', ')} }, "B": { ${CRITERIA.map((c) => `"${c}": 0`).join(', ')} } },
  "defects": { "A": ["concrete defect"], "B": ["concrete defect"] },
  "reason": "one or two sentences"
}
\`\`\`
`;

function newId(topic) {
  const slug = topic.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'comparison';
  return `${new Date().toISOString().slice(0, 10)}-${slug}-${randomBytes(2).toString('hex')}`;
}

async function create(args) {
  const files = [args.a, args.b].map((f) => path.resolve(String(f)));
  for (const f of files) need(existsSync(f), `Image not found: ${f}`);
  const topic = String(args.topic ?? 'untitled');
  const id = newId(topic);
  const swap = randomInt(2) === 1;
  const order = swap ? [1, 0] : [0, 1];
  const labels = [String(args['a-label'] ?? args.a), String(args['b-label'] ?? args.b)];
  need(labels[0] !== labels[1], 'Both images have the same label: the result could not tell them apart.');
  const art = await normalise(order.map((i) => files[i]));
  const dir = path.join(OPEN, id);
  await mkdir(dir, { recursive: true });
  await mkdir(SEALED, { recursive: true });
  const png = (url) => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  await writeFile(path.join(dir, 'A.png'), png(art.single[0]));
  await writeFile(path.join(dir, 'B.png'), png(art.single[1]));
  await writeFile(path.join(dir, 'sheet.png'), png(art.sheet));
  await writeFile(path.join(dir, 'rubric.md'), rubric(topic));
  const sealed = { id, nonce: randomBytes(16).toString('hex'), A: labels[order[0]], B: labels[order[1]], sources: { A: files[order[0]], B: files[order[1]] } };
  await writeJson(path.join(SEALED, `${id}.json`), sealed);
  // Undeclared marks count as recognisable: the honest default is "not fully blind".
  const marks = typeof args.marks === 'string' ? args.marks.split(',').map((m) => m.trim()).filter((m) => m && m !== 'none') : ['undeclared'];
  await writeJson(path.join(dir, 'record.json'), {
    id, topic, created: new Date().toISOString(), status: 'OPEN', size: `${art.width}x${art.height}`, fullyBlind: marks.length === 0,
    recognisable: marks, seal: sha(JSON.stringify(sealed)),
  });
  console.log(`Created ${id}${marks.length ? ` (fullyBlind: false, ${marks.join(', ')})` : ''}`);
  console.log(`Give judges only: ${['A.png', 'B.png', 'sheet.png', 'rubric.md'].map((f) => path.relative(ROOT, path.join(dir, f))).join(' ')}`);
}

async function pending(args) {
  const topic = String(args.topic ?? 'untitled');
  const id = newId(topic);
  const dir = path.join(OPEN, id);
  await mkdir(dir, { recursive: true });
  const reason = typeof args.pending === 'string' ? args.pending : 'No reference image is available.';
  await writeJson(path.join(dir, 'record.json'), { id, topic, created: new Date().toISOString(), status: 'PENDING', reason });
  console.log(`Recorded ${id} as PENDING: ${reason}`);
}

function checkVerdict(v) {
  need(v && ['A', 'B', 'tie'].includes(v.winner), 'verdict.winner must be "A", "B" or "tie".');
  need(typeof v.confidence === 'number' && v.confidence >= 0 && v.confidence <= 1, 'verdict.confidence must be between 0 and 1.');
  for (const side of ['A', 'B']) for (const c of CRITERIA) {
    const s = v.scores?.[side]?.[c];
    need(typeof s === 'number' && s >= 0 && s <= 10, `verdict.scores.${side}.${c} must be a number from 0 to 10.`);
  }
  need(typeof v.reason === 'string' && v.reason.trim().length > 0, 'verdict.reason is empty.');
}

const verdictsOf = async (dir) => (await readdir(dir)).filter((f) => /^verdict-\d+\.json$/.test(f)).sort();

async function verdict(args) {
  const dir = folder(args.verdict);
  const record = await readJson(path.join(dir, 'record.json'));
  need(record.status === 'OPEN', `Comparison ${record.id} is ${record.status}: it does not accept verdicts.`);
  const judge = Number(args.judge);
  need(Number.isInteger(judge) && judge > 0, '--judge must be a positive number.');
  const target = path.join(dir, `verdict-${judge}.json`);
  need(!existsSync(target), `Judge ${judge} has already voted.`);
  need(typeof args.file === 'string' && existsSync(args.file), 'Missing --file verdict.json.');
  let data;
  try { data = await readJson(args.file); } catch { throw new UsageError(`${args.file} is not valid JSON.`); }
  checkVerdict(data);
  await writeJson(target, { judge, stored: new Date().toISOString(), ...data });
  const n = (await verdictsOf(dir)).length;
  console.log(`Stored verdict ${judge} of ${record.id}. ${n < MIN_VERDICTS ? `${MIN_VERDICTS - n} more before it can be revealed.` : 'It can be revealed.'}`);
}

async function reveal(args) {
  const dir = folder(args.reveal);
  const record = await readJson(path.join(dir, 'record.json'));
  need(record.status === 'OPEN', `Comparison ${record.id} is ${record.status}.`);
  const names = await verdictsOf(dir);
  need(names.length >= MIN_VERDICTS, `Refusing to reveal: ${names.length} of ${MIN_VERDICTS} verdicts stored.`);
  const sealed = await readJson(path.join(SEALED, `${record.id}.json`));
  need(sha(JSON.stringify(sealed)) === record.seal, 'The sealed mapping does not match the hash published at creation: this comparison is void.');
  const list = await Promise.all(names.map((n) => readJson(path.join(dir, n))));
  const votes = { A: 0, B: 0, tie: 0 };
  for (const v of list) votes[v.winner]++;
  const mean = (side) => Object.fromEntries(CRITERIA.map((c) => [c, Number((list.reduce((a, v) => a + v.scores[side][c], 0) / list.length).toFixed(2))]));
  const overall = (m) => Number((Object.values(m).reduce((a, b) => a + b, 0) / CRITERIA.length).toFixed(2));
  const [a, b] = [mean('A'), mean('B')];
  const side = votes.A > votes.B ? 'A' : votes.B > votes.A ? 'B' : null;
  const result = {
    id: record.id, topic: record.topic, revealed: new Date().toISOString(), judges: list.length, fullyBlind: record.fullyBlind, recognisable: record.recognisable,
    mapping: { A: sealed.A, B: sealed.B }, votes, winner: side ? sealed[side] : 'tie', unanimous: side !== null && votes[side] === list.length,
    meanConfidence: Number((list.reduce((x, v) => x + v.confidence, 0) / list.length).toFixed(2)),
    scores: { [sealed.A]: { overall: overall(a), ...a }, [sealed.B]: { overall: overall(b), ...b } },
    defects: { [sealed.A]: list.flatMap((v) => v.defects?.A ?? []), [sealed.B]: list.flatMap((v) => v.defects?.B ?? []) },
  };
  await writeJson(path.join(dir, 'result.json'), result);
  await writeJson(path.join(dir, 'record.json'), { ...record, status: 'REVEALED' });
  console.log(`${record.topic}: ${result.winner === 'tie' ? 'tie' : `"${result.winner}" wins`} (${votes.A}-${votes.B}, ${votes.tie} ties)${record.fullyBlind ? '' : ' [not fully blind]'}`);
}

async function list() {
  if (!existsSync(OPEN)) return;
  for (const id of (await readdir(OPEN)).sort()) {
    const file = path.join(OPEN, id, 'record.json');
    if (!existsSync(file)) continue;
    const r = await readJson(file);
    console.log(`${id}  ${r.status}  ${r.status === 'PENDING' ? r.reason : `${(await verdictsOf(path.join(OPEN, id))).length} verdicts`}`);
  }
}

const args = parseArgs();
try {
  if (args.list) await list();
  else if (args.verdict) await verdict(args);
  else if (args.reveal) await reveal(args);
  else if (args.pending) await pending(args);
  else if (args.a && args.b) await create(args);
  else throw new UsageError('Usage: --a img --b img --topic name [--marks none|logo,hud] | --verdict id --judge n --file f | --reveal id | --topic name --pending why | --list');
} catch (e) {
  if (!(e instanceof UsageError)) throw e;
  console.error(e.message);
  process.exit(2);
}
