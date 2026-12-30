import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** The blind protocol must be impossible to bend by accident: order hidden, one vote per judge, no early reveal, no late change. */
test('blind comparison protocol', () => {
  const box = mkdtempSync(path.join(tmpdir(), 'm11-compare-'));
  const run = (...args: string[]): { ok: boolean; out: string } => {
    try {
      return { ok: true, out: execFileSync('node', ['tools/compare/compare.mjs', ...args], { cwd: root, env: { ...process.env, M11_COMPARE_ROOT: box }, encoding: 'utf8', stdio: 'pipe' }) };
    } catch (e) { return { ok: false, out: String((e as { stderr: string }).stderr) }; }
  };
  const [a, b] = ['public/logos/icon-512.png', 'public/logos/11meters.webp'];
  const created = run('--a', a, '--b', b, '--topic', 'Protocol test', '--marks', 'none');
  expect(created.out).toContain('Created');
  const id = readdirSync(path.join(box, 'comparisons'))[0]!;
  const dir = path.join(box, 'comparisons', id);
  const record = JSON.parse(readFileSync(path.join(dir, 'record.json'), 'utf8')) as { fullyBlind: boolean };
  expect(record.fullyBlind).toBe(true);
  // Nothing a judge can open says which file is which.
  for (const f of ['record.json', 'rubric.md']) expect(readFileSync(path.join(dir, f), 'utf8')).not.toContain('logos');
  const size = (f: string): string => { const png = readFileSync(path.join(dir, f)); return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`; };
  expect(size('A.png')).toBe(size('B.png'));

  const scores = { composition: 7, readability: 7, materials: 7, lighting: 7, character: 7, polish: 7 };
  const file = path.join(box, 'v.json');
  writeFileSync(file, JSON.stringify({ winner: 'A', confidence: 2, scores: { A: scores, B: scores }, reason: 'x' }));
  expect(run('--verdict', id, '--judge', '1', '--file', file).ok, 'invalid verdicts are rejected').toBe(false);
  writeFileSync(file, JSON.stringify({ winner: 'A', confidence: 0.6, scores: { A: scores, B: scores }, defects: { A: [], B: [] }, reason: 'cleaner' }));
  expect(run('--verdict', id, '--judge', '1', '--file', file).ok).toBe(true);
  expect(run('--verdict', id, '--judge', '1', '--file', file).out).toContain('already voted');
  expect(run('--verdict', id, '--judge', '2', '--file', file).ok).toBe(true);
  expect(run('--reveal', id).out).toContain('Refusing to reveal: 2 of 3');
  expect(run('--verdict', id, '--judge', '3', '--file', file).ok).toBe(true);

  const sealed = path.join(box, 'sealed', `${id}.json`);
  const original = readFileSync(sealed, 'utf8');
  const forged = JSON.parse(original) as { A: string; B: string };
  [forged.A, forged.B] = [forged.B, forged.A];
  writeFileSync(sealed, JSON.stringify(forged));
  expect(run('--reveal', id).out).toContain('void');
  writeFileSync(sealed, original);

  expect(run('--reveal', id).ok).toBe(true);
  const result = JSON.parse(readFileSync(path.join(dir, 'result.json'), 'utf8')) as { winner: string; mapping: { A: string } };
  expect(result.winner).toBe(result.mapping.A);
  expect(run('--verdict', id, '--judge', '4', '--file', file).out).toContain('REVEALED');
});
