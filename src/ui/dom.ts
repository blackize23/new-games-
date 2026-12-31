/** Tiny DOM vocabulary shared by every screen. */

/** Anything `h` accepts as a child. */
export type Kid = Node | string | number | null | undefined | false;

/** Attributes of `h`: `class`, `html`, `style` (custom properties allowed), `on*` listeners and plain attributes. */
export interface Props {
  class?: string;
  html?: string;
  style?: Readonly<Record<string, string | number>>;
  on?: { readonly [K in keyof HTMLElementEventMap]?: (e: HTMLElementEventMap[K]) => void };
  [attribute: string]: unknown;
}

/** Create an element with attributes and children. Text children are always escaped by the browser. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (name === 'class') el.className = String(value);
    else if (name === 'html') el.innerHTML = String(value);
    else if (name === 'style') for (const [p, v] of Object.entries(value as Record<string, string | number>)) el.style.setProperty(p, String(v));
    else if (name === 'on') for (const [type, fn] of Object.entries(value as Record<string, EventListener>)) el.addEventListener(type, fn);
    else el.setAttribute(name, value === true ? '' : String(value));
  }
  for (const kid of kids) if (kid !== null && kid !== undefined && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
}

/** Shorthand for the two elements used most. */
export const div = (cls: string, ...kids: Kid[]): HTMLDivElement => h('div', { class: cls }, ...kids);
/** A span with a class. */
export const span = (cls: string, ...kids: Kid[]): HTMLSpanElement => h('span', { class: cls }, ...kids);

/** Write text only when it changed: cheap enough for per-frame use. */
export function setText(el: Element, text: string): void { if (el.textContent !== text) el.textContent = text; }

/**
 * Tells the style sheet how wide the words of a title are, in ems: `--em` for all of them in one line, `--word` for the widest.
 * The sheet divides the room of the layout by it.
 * Reads the layout, so only when the words change; the figure holds for every window size.
 */
export function measureEm(title: HTMLElement): void {
  const size = parseFloat(getComputedStyle(title).fontSize);
  let px = 0;
  let widest = 0;
  for (const word of title.children) { const w = (word as HTMLElement).offsetWidth; px += w; widest = Math.max(widest, w); }
  // 0.22 em is the space between two words.
  if (px === 0) return;
  title.style.setProperty('--em', (px / size + 0.22 * (title.children.length - 1)).toFixed(2));
  title.style.setProperty('--word', (widest / size).toFixed(2));
}

/** Clamp to a range. */
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
/** Index that wraps around a list. */
export const wrap = (i: number, n: number): number => ((i % n) + n) % n;
