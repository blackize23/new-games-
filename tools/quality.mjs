/** Prints `quality/status.json` as a table: `npm run quality [-- --json]`. */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../quality/status.json');
const status = JSON.parse(await readFile(file, 'utf8'));
if (process.argv.includes('--json')) { console.log(JSON.stringify(status, null, 2)); process.exit(0); }

const rows = Object.entries(status.departments).map(([name, d]) => {
  const history = d.history ?? [];
  const before = history.length > 1 ? history.at(-2)?.score : null;
  const trend = typeof d.score === 'number' && typeof before === 'number' ? (d.score > before ? '+' : d.score < before ? '-' : '=') : '';
  return {
    department: name, owner: String(d.owner ?? ''), state: d.state, iter: String(d.iteration ?? 0),
    score: typeof d.score === 'number' ? `${d.score.toFixed(1)}${trend}` : '-', target: Number(d.target).toFixed(1),
    gap: typeof d.score === 'number' ? Math.max(0, d.target - d.score).toFixed(1) : '-', defects: String((d.openDefects ?? []).length),
  };
});
const head = Object.keys(rows[0] ?? { department: '' });
const width = Object.fromEntries(head.map((h) => [h, Math.max(h.length, ...rows.map((r) => r[h].length))]));
const line = (r) => head.map((h) => (h === 'department' || h === 'state' ? r[h].padEnd(width[h]) : r[h].padStart(width[h]))).join('  ');
console.log(line(Object.fromEntries(head.map((h) => [h, h.toUpperCase()]))));
console.log(head.map((h) => '-'.repeat(width[h])).join('  '));
for (const r of rows) console.log(line(r));

const scored = Object.values(status.departments).filter((d) => typeof d.score === 'number');
const approved = Object.values(status.departments).filter((d) => d.state === 'APPROVED').length;
const mean = scored.length ? (scored.reduce((a, d) => a + d.score, 0) / scored.length).toFixed(2) : '-';
console.log(`\n${approved}/${rows.length} approved, ${scored.length} scored, mean ${mean}. Updated ${status.updated}.`);
if (status.note) console.log(status.note);
