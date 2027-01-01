/**
 * Minifiers leave template strings alone, so every comment and indent of the shaders would be downloaded by every player.
 * This step of the production build takes them out. It changes nothing else: names, lines and preprocessor directives stay.
 */
import type { Plugin } from 'vite';

/** Words that only a shader has. */
const SHADER = /\b(?:vec[234]|mat[34]|varying|gl_\w+)\b|#include </;

/** End of the template that opens at `from` (just after its backtick), and the places it is filled in. */
function scan(code: string, from: number): { end: number; holes: [number, number][] } | null {
  const holes: [number, number][] = [];
  for (let i = from; i < code.length; i++) {
    if (code[i] === '\\') i++;
    else if (code[i] === '`') return { end: i, holes };
    else if (code[i] === '$' && code[i + 1] === '{') {
      const start = i;
      let depth = 1;
      for (i += 2; i < code.length && depth > 0; i++) {
        const c = code[i];
        if (c === '{') depth++;
        else if (c === '}') depth--;
        else if (c === '`') { const inner = scan(code, i + 1); if (!inner) return null; i = inner.end; }
        else if (c === '\'' || c === '"') { for (i++; i < code.length && code[i] !== c; i++) if (code[i] === '\\') i++; }
      }
      holes.push([start, i]);
      i--;
    }
  }
  return null;
}

/** A shader without comments, indents and empty lines. The first and last line breaks stay: pieces are glued together. */
export function strip(glsl: string): string {
  return glsl.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, '').replace(/[ \t]+/g, ' ').replace(/ ?\n[\s]*/g, '\n');
}

/** The same source with its shaders stripped. */
export function stripShaders(code: string): string {
  let out = '', at = 0;
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    // Quotes and backticks inside comments and plain strings open nothing.
    if (c === '/' && code[i + 1] === '/') { i = code.indexOf('\n', i); if (i < 0) break; continue; }
    if (c === '/' && code[i + 1] === '*') { i = code.indexOf('*/', i) + 1; if (i < 1) break; continue; }
    if (c === '\'' || c === '"') { for (i++; i < code.length && code[i] !== c && code[i] !== '\n'; i++) if (code[i] === '\\') i++; continue; }
    if (c !== '`') continue;
    const found = scan(code, i + 1);
    if (!found) break;
    if (SHADER.test(code.slice(i + 1, found.end))) {
      const kept: string[] = [];
      let text = '', from = i + 1;
      for (const [a, b] of found.holes) { text += `${code.slice(from, a)}\u0001${kept.length}\u0001`; kept.push(code.slice(a, b)); from = b; }
      text += code.slice(from, found.end);
      // A hole inside a comment goes with it.
      out += code.slice(at, i + 1) + strip(text).replace(/\u0001(\d+)\u0001/g, (_, n: string) => kept[Number(n)]!);
      at = found.end;
    }
    i = found.end;
  }
  return out + code.slice(at);
}

/** Vite plugin, production build only. */
export const leanShaders = (): Plugin => ({
  name: 'm11-lean-shaders',
  apply: 'build',
  enforce: 'pre',
  transform(code, id) { return /[\\/]src[\\/].*\.ts$/.test(id.split('?')[0]!) && !id.includes('node_modules') ? { code: stripShaders(code), map: null } : null; },
});
