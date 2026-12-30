import { expect, type Page } from '@playwright/test';
import type {} from '../../src/engine/capture';

/** Console errors and uncaught exceptions of a page. Every test ends by checking that the list is empty. */
export function watchProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(`${e.message}\n${e.stack ?? ''}`));
  return problems;
}

/** Open the game and wait until it can be played. */
export async function open(page: Page, query: string): Promise<string[]> {
  const problems = watchProblems(page);
  await page.goto(`./?${query}`);
  await page.waitForFunction(() => window.__M11 !== undefined);
  await page.evaluate(() => window.__M11!.ready);
  return problems;
}

/** Current state of the game. */
export const state = (page: Page) => page.evaluate(() => window.__M11!.state());

/** CSS pixel of a point of the goal plane. */
export async function goalPixel(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const ndc = await page.evaluate(([gx, gy]) => window.__M11!.project(gx!, gy!, 0), [x, y]);
  expect(ndc, 'goal must be in front of the camera').not.toBeNull();
  const size = page.viewportSize()!;
  return { x: (ndc!.x * 0.5 + 0.5) * size.width, y: (0.5 - ndc!.y * 0.5) * size.height };
}

/** Step the manual clock until a condition holds. Returns false on timeout (simulated seconds). */
export function stepUntil(page: Page, what: 'ready' | 'strike' | 'reaction' | 'results', timeout = 30): Promise<boolean> {
  return page.evaluate(([w, limit]) => {
    const api = window.__M11!;
    for (let t = 0; t < limit; t += 1 / 60) {
      const s = api.state();
      if (w === 'results' ? s.screen === 'results' : w === 'strike' ? s.snapshot?.phase === 'flight' : s.stage === w) return true;
      api.advance(1 / 60, 60, false);
    }
    return false;
  }, [what, timeout] as const);
}
