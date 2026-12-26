import { LIMITS, TOUCHES, readSettings, type Settings } from './sound/settings';

// An object in a link: how it is touched, then each number in order, to a thousandth of its range.
const KEYS = Object.keys(LIMITS) as Array<keyof typeof LIMITS>;
export const writeLink = (settings: Settings) => `#o=${settings.touch}.${KEYS.map(key => { const [low, high] = LIMITS[key]; return Math.round((settings[key] - low) / (high - low) * 1000).toString(36); }).join('.')}`;
export function readLink(hash: string): Settings | null {
  const [touch, ...numbers] = (/^#o=([\w.]{1,120})$/.exec(hash)?.[1] ?? '').split('.');
  if (!TOUCHES.some(item => item.id === touch) || numbers.length !== KEYS.length) return null;
  return readSettings({ touch, ...Object.fromEntries(KEYS.map((key, index) => { const [low, high] = LIMITS[key]; return [key, low + (high - low) * parseInt(numbers[index], 36) / 1000]; })) });
}
