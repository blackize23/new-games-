/** Original vector icons on a 24-unit grid. They inherit the text colour and are decorative: labels carry the meaning. */

const PATHS = {
  left: 'M15.5 3 7 12l8.5 9h-5L2 12l8.5-9z',
  right: 'M8.5 3 17 12l-8.5 9h5L22 12l-8.5-9z',
  double: 'M4 4h5l6 8-6 8H4l6-8zM12 4h5l6 8-6 8h-5l6-8z',
  pause: 'M7.5 4H12L9.5 20H5zM15.5 4H20l-2.5 16H13z',
  lock: 'M7 10V8a5 5 0 0 1 10 0v2h2v11H5V10zm3 0h4V8a2 2 0 0 0-4 0zm1 4v4h2v-4z',
  star: 'M12 1.8 15 8.7l7.5.7-5.7 4.9 1.7 7.3L12 17.7l-6.5 3.9 1.7-7.3L1.5 9.4 9 8.7z',
  check: 'M3 12.5 6.5 9l4 4L18 4.5 21.5 8 10.5 20z',
  replay: 'M12 4V0L5 6l7 6V8a5 5 0 1 1-4.8 6.5H3A9 9 0 1 0 12 4z',
  mouse: 'M12 2a6.5 6.5 0 0 1 6.5 6.5v7a6.5 6.5 0 0 1-13 0v-7A6.5 6.5 0 0 1 12 2zm-1.5 2.3A4.5 4.5 0 0 0 7.5 8.5V10h3zM7.5 12v3.5a4.5 4.5 0 0 0 9 0v-7a4.5 4.5 0 0 0-3-4.2V12z',
  touch: 'M9 2.8a2.3 2.3 0 0 1 4.6 0V10l5.2 1.2A2.8 2.8 0 0 1 21 14.5L19.5 22H10l-6-8.5a1.9 1.9 0 0 1 2.8-2.5L9 13zM5 6a6.5 6.5 0 0 1 2-4.7l1.3 1.5A4.5 4.5 0 0 0 7 6zM17.6 6a6.5 6.5 0 0 0-2-4.7l-1.3 1.5A4.5 4.5 0 0 1 15.6 6z',
  keys: 'M8.5 3h7v7h-7zm3.5 1.8L9.9 7.5h4.2zM1 12h7v7H1zm2 3.5 2.7 2.1v-4.2zM8.5 12h7v7h-7zm3.5 5.2 2.1-2.7H9.9zM16 12h7v7h-7zm5 3.5-2.7-2.1v4.2z',
  pad: 'M7 5h10c3 0 4.5 2.5 5.3 7 .6 3.6.5 7-1.8 7-2 0-3-3.5-5-3.5h-7c-2 0-3 3.5-5 3.5-2.3 0-2.4-3.4-1.8-7C2.5 7.5 4 5 7 5zm0 2.8v1.9H5.1v1.8H7v1.9h1.8v-1.9h1.9V9.7H8.8V7.8zm9 0a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zm-2 2.7a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z',
  enter: 'M19 4h3v11H9v4.5L2 13.5l7-6V12h10z',
  updown: 'M12 1.5 18 9H6zM12 22.5 18 15H6z',
  trophy: 'M6 2h12v2h4v3.5c0 3-2 5-5 5.3a6 6 0 0 1-3.5 2.9V18H17v4H7v-4h3.5v-2.3A6 6 0 0 1 7 12.8c-3-.3-5-2.3-5-5.3V4h4zm0 4H4v1.5c0 1.6.7 2.7 2.2 3.1A8 8 0 0 1 6 9zm12 0v3c0 .6 0 1.1-.2 1.6C19.3 10.2 20 9.1 20 7.5V6z',
  swap: 'M6 3 1 8l5 5V9.5h10v-3H6zM18 11v3.5H8v3h10V21l5-5z',
  target: 'M12 1a11 11 0 1 1 0 22 11 11 0 0 1 0-22zm0 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 3.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9z',
  shirt: 'M8 2c.8 1.6 2.2 2.4 4 2.4S15.2 3.600 16 2l6.500 3.500-2.300 5.500-2.700-1V22h-11V10l-2.700 1L1.500 5.500z',
  sliders: 'M2 5h9V3h4v2h7v3h-7v2h-4V8H2zM2 16h4v-2h4v2h12v3H10v2H6v-2H2z',
} as const;

/** Icon names. */
export type IconId = keyof typeof PATHS;

/** SVG markup of an icon, sized by CSS (`.ico`). */
export const icon = (id: IconId): string => `<svg class="ico ico-${id}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${PATHS[id]}"/></svg>`;

const T = 'M0 0H10.4V3.6H6.9V15H3.3V3.6H0Z';
const three = (x: number): string => `M${x} 0h10v6l-1.3 1.5 1.3 1.5v6h-10v-3.5h6.4v-2.3h-3.8v-3.4h3.8v-2.3h-6.4z`;

/** The T33 STUDIOS monogram: three blocks cut with the angle of the game. Each block is a separate `path` for the ident, with its place written
 * in its own coordinates: Safari drops a `transform` attribute as soon as the tween engine writes the style, and the three blocks fell on one spot. */
export const studioMark = (): string => '<svg class="t33" viewBox="-0.4 -0.4 40 15.8" role="img" aria-label="T33 Studios"><g transform="translate(4.9 0) skewX(-18)">'
  + [T, three(11.6), three(22.8)].map((d) => `<path fill="currentColor" d="${d}"/>`).join('') + '</g></svg>';
