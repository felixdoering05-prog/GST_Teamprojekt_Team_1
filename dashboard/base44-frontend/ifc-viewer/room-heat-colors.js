export const ROOM_HEAT_STOPS = [
  { value: 16, color: '#477ac5' },
  { value: 20, color: '#54b7cb' },
  { value: 23, color: '#e9d77e' },
  { value: 26, color: '#ed9a53' },
  { value: 30, color: '#cc514e' },
];

export const ROOM_NO_DATA = '#d5dbe1';

export function roomHeatColor(value) {
  if (!Number.isFinite(value)) return ROOM_NO_DATA;
  const first = ROOM_HEAT_STOPS[0], last = ROOM_HEAT_STOPS.at(-1);
  if (value <= first.value) return first.color;
  if (value >= last.value) return last.color;
  const index = ROOM_HEAT_STOPS.findIndex(stop => stop.value >= value);
  const lower = ROOM_HEAT_STOPS[index - 1], upper = ROOM_HEAT_STOPS[index];
  const mix = (value - lower.value) / (upper.value - lower.value);
  return '#' + [1, 3, 5].map(offset => {
    const a = parseInt(lower.color.slice(offset, offset + 2), 16);
    const b = parseInt(upper.color.slice(offset, offset + 2), 16);
    return Math.round(a + (b - a) * mix).toString(16).padStart(2, '0');
  }).join('');
}

const channel = value => { const c = value / 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };
const luminance = hex => [1, 3, 5].map(offset => channel(parseInt(hex.slice(offset, offset + 2), 16)))
  .reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
const contrast = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
export const ROOM_LABEL_DARK = '#16202b';

/** Schriftfarbe für einen Wert, der direkt auf seiner Heat-Farbe steht: die mit dem höheren Kontrast. */
export function roomLabelInk(value) {
  const background = luminance(roomHeatColor(value));
  return contrast(background, luminance(ROOM_LABEL_DARK)) >= contrast(background, 1) ? 'dark' : 'light';
}
