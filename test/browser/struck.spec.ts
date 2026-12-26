import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const opened = async (page: Page, hash = '') => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(`./${hash}`);
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  return errors;
};
const slide = (page: Page, name: string, value: string) => page.getByLabel(name, { exact: true }).evaluate((input: HTMLInputElement, to) => { input.value = to; input.dispatchEvent(new Event('input', { bubbles: true })); }, value);

test('plays from the object, the keys and the keyboard, and keeps what was made', async ({ page }, info) => {
  const outside: string[] = [];
  page.on('request', request => { if (!/^(http:\/\/127\.0\.0\.1:4210|data:|blob:)/.test(request.url())) outside.push(request.url()); });
  const errors = await opened(page), shot = (name: string) => page.screenshot({ path: info.outputPath(`${info.project.name}-${name}.png`), fullPage: true });
  await shot('first');
  const object = page.getByRole('button', { name: /^The object/ }); await object.scrollIntoViewIfNeeded();
  const box = (await object.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.28, box.y + box.height * 0.5); await page.mouse.down(); await page.waitForTimeout(150); await page.mouse.up();
  await expect(page.locator('.slider', { hasText: 'Place' }).locator('output')).toHaveText(/^5\d% in$/);
  await page.getByRole('button', { name: 'Bell', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Bell', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Bow', exact: true }).click();
  const key = page.getByRole('button', { name: 'E 4', exact: true }); await key.scrollIntoViewIfNeeded();
  const at = (await key.boundingBox())!;
  await page.mouse.move(at.x + at.width / 2, at.y + at.height * 0.9); await page.mouse.down();
  await expect(key).toHaveClass(/down/); await page.waitForTimeout(500); await shot('bowed'); await page.mouse.up();
  await expect(key).not.toHaveClass(/down/);
  await page.keyboard.down('a'); await expect(page.getByRole('button', { name: 'C 3', exact: true })).toHaveClass(/down/); await page.keyboard.up('a');
  await slide(page, 'Shape', '0.75');
  await expect(page.locator('.slider', { hasText: 'Shape' }).locator('output')).toHaveText('Bell, 50% skin');
  await page.waitForTimeout(500); await page.reload();
  await expect(page.locator('.slider', { hasText: 'Shape' }).locator('output')).toHaveText('Bell, 50% skin');
  await page.getByLabel('Object to start from').selectOption({ label: 'Sheet steel' });
  await expect(page.getByRole('button', { name: 'Plate', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await shot('steel');
  await page.getByRole('button', { name: 'Find an Object' }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(outside).toEqual([]); expect(errors).toEqual([]);
});

test('saves the sound as a file', async ({ page }) => {
  await opened(page);
  await page.getByLabel('Object to start from').selectOption({ label: 'Glass rod' });
  const waiting = page.waitForEvent('download'); await page.getByRole('button', { name: 'Save as WAV' }).click();
  const download = await waiting; expect(download.suggestedFilename()).toBe('Glass rod.wav');
  const file = readFileSync((await download.path())!);
  expect(file.toString('latin1', 0, 4)).toBe('RIFF'); expect(file.readUInt32LE(40)).toBe(file.length - 44);
  let peak = 0; for (let index = 44; index < file.length; index += 2) peak = Math.max(peak, Math.abs(file.readInt16LE(index)));
  expect(peak).toBeGreaterThan(29000);
});

test('in Discobot it plays a lane on time, keeps its settings and sends a drum', async ({ page }, info) => {
  await page.route('**/host.html', route => route.fulfill({ contentType: 'text/html', body: readFileSync('test/browser/host.html', 'utf8') }));
  await page.goto('./host.html');
  const seen = () => page.evaluate(() => (window as any).seen), struck = page.frameLocator('#g');
  await expect.poll(async () => (await seen()).ready?.name).toBe('Struck');
  await struck.getByRole('button', { name: 'Play Bass' }).click();
  await expect(struck.getByRole('button', { name: 'Play Bass' })).toHaveAttribute('aria-pressed', 'true');
  const sound = () => page.frames()[1].evaluate(() => { const e = (window as any).struck, c = e.context; return { state: c?.state, time: c?.currentTime, rate: c?.sampleRate, node: Boolean(e.node), taps: [...e.taps.keys()], says: document.querySelector('.status')?.textContent }; });
  await expect.poll(async () => (await seen()).blocks['synth:2'] ?? 0).toBeGreaterThan(5).catch(async cause => { console.log('sound:', JSON.stringify(await sound()), 'seen:', JSON.stringify(await seen())); await page.waitForTimeout(1000); console.log('a second on:', JSON.stringify(await sound())); throw cause; });
  const wall = await page.evaluate(() => { const w = performance.timeOrigin + performance.now() + 700; (window as any).send({ type: 'notes', source: 'synth:2', events: [{ kind: 'note', id: 1, note: 60, velocity: 0.9, wall: w, durationMs: 300 }] }); return w; });
  await expect.poll(async () => (await seen()).loud['synth:2'] ?? 0).toBeGreaterThan(0.02);
  const heard = await seen();
  // It is asked to sound 120 ms before the note is to be heard, which is when Discobot will play it.
  console.log(`played ${Math.round(wall - heard.walls['synth:2'])} ms ahead, late ${heard.late}`);
  expect(Math.abs(wall - 120 - heard.walls['synth:2'])).toBeLessThan(30); expect(heard.loud.page ?? 0).toBeLessThan(0.001);
  await page.evaluate(() => { const { send } = window as any; send({ type: 'setState', state: { settings: { touch: 'blow', shape: 1 }, lanes: ['synth:1'] } }); send({ type: 'getState', id: 5 }); });
  await expect(struck.getByRole('button', { name: 'Blow', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(struck.getByRole('button', { name: 'Play Synth 1' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await seen()).states.at(-1)?.settings.touch).toBe('blow');
  await struck.getByLabel('Drum to send it to').selectOption({ label: 'Low Tom' });
  await struck.getByRole('button', { name: 'Send to Drum' }).click();
  await expect.poll(async () => (await seen()).sounds?.files[0].lane).toBe('snare2');
  await page.screenshot({ path: info.outputPath(`${info.project.name}-framed.png`) });
});
