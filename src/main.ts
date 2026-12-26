import '@fontsource-variable/familjen-grotesk';
import './style.css';
import { h, download } from './dom';
import { SHAPES } from './sound/shapes';
import { LIMITS, TOUCHES, readSettings, type Settings } from './sound/settings';
import { strike } from './sound/instrument';
import { PRESETS } from './presets';
import { Picture } from './picture';
import { Engine } from './engine';
import { join, type Hosted } from './host/guest';
import { readLink, writeLink } from './link';
import { wavOf } from './wav';

const framed = parent !== window, KEEP = 'discobot_struck_v1';
const kept = () => { try { return JSON.parse(localStorage.getItem(KEEP) ?? 'null'); } catch { return null; } };
let settings: Settings = readLink(location.hash) ?? (framed ? PRESETS[0].settings : readSettings(kept())), home = 60, octave = 48, guest: Hosted | null = null;
const engine = new Engine(settings), app = document.getElementById('app')!, still = matchMedia('(prefers-reduced-motion: reduce)');
const status = h('p', { class: 'status', role: 'status' }), say = (text: string) => { status.textContent = text; };

// ---- playing
let next = 1, saving = 0;
const down = new Map<string, number>();
const on = (key: string, note: number, velocity: number) => {
  if (down.has(key) || note < 0 || note > 127) return;
  const id = next++; down.set(key, id); home = note;
  engine.ready().catch(() => say('The sound could not be started in this browser.'));
  engine.play({ kind: 'on', id, note, velocity, time: 0 }); picture.hit(note, velocity);
  keys.get(note)?.classList.add('down');
};
const off = (key: string, note?: number) => { const id = down.get(key); if (id === undefined) return; down.delete(key); engine.play({ kind: 'off', id, time: 0 }); if (note !== undefined) keys.get(note)?.classList.remove('down'); };
const letGo = () => { for (const key of [...down.keys()]) off(key); for (const key of keys.values()) key.classList.remove('down'); };
addEventListener('blur', letGo);

function change(patch: Partial<Settings>, told = true) {
  settings = { ...settings, ...patch }; engine.set(settings); paint();
  if (!told) return;
  clearTimeout(saving); saving = window.setTimeout(() => { if (framed) guest?.changed(); else try { localStorage.setItem(KEEP, JSON.stringify(settings)); } catch { /* a private window keeps nothing */ } }, 300);
}

// ---- the object
const canvas = h('canvas', { class: 'object', tabindex: '0', role: 'button', 'aria-label': 'The object. Press it to hear it; where you press is where it is touched' }), picture = new Picture(canvas, () => still.matches);
canvas.addEventListener('pointerdown', event => {
  event.preventDefault(); canvas.setPointerCapture(event.pointerId); canvas.focus({ preventScroll: true });
  // Both halves of an object are the same, so the far side is the near side.
  const at = picture.placeAt(event.clientX), box = canvas.getBoundingClientRect(); change({ place: Math.max(LIMITS.place[0], Math.min(at, 1 - at)) });
  on('object', home, 0.45 + 0.5 * Math.min(1, Math.abs(event.clientY - box.top) / box.height));
});
for (const name of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(name, () => off('object', home));
canvas.addEventListener('keydown', event => { if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) { event.preventDefault(); on('object', home, 0.8); } });
canvas.addEventListener('keyup', event => { if (event.key === 'Enter' || event.key === ' ') off('object', home); });

// ---- the controls
const paints: Array<() => void> = [];
type Dial = Exclude<keyof Settings, 'touch'>;
const percent = (value: number) => `${Math.round(value * 100)}%`;
function slider(key: Dial, name: string, says: string, words: (value: number) => string = percent) {
  const [low, high] = LIMITS[key], id = `s-${key}`, curved = key === 'ring';
  // Seconds are felt by how many times longer they are.
  const to = (value: number) => (curved ? Math.log(value / low) / Math.log(high / low) : (value - low) / (high - low)), from = (value: number) => (curved ? low * (high / low) ** value : low + (high - low) * value);
  const input = h('input', { type: 'range', id, min: '0', max: '1', step: '0.005', onInput: () => change({ [key]: from(Number(input.value)) }) }), shown = h('output', { for: id });
  paints.push(() => { input.value = String(to(settings[key])); shown.textContent = words(settings[key]); input.setAttribute('aria-valuetext', words(settings[key])); });
  return h('div', { class: 'slider', title: says }, h('label', { for: id }, name), shown, input);
}
const shapeWords = (value: number) => { const at = Math.floor(value), part = value - at; return part < 0.05 ? SHAPES[at].name : part > 0.95 ? SHAPES[at + 1].name : `${SHAPES[at].name}, ${Math.round(part * 100)}% ${SHAPES[at + 1].name.toLowerCase()}`; };
const stops = h('div', { class: 'stops', role: 'group', 'aria-label': 'Shapes' }, ...SHAPES.map((shape, index) => { const button = h('button', { title: shape.says, onClick: () => { change({ shape: index }); tap(); } }, shape.name); paints.push(() => button.setAttribute('aria-pressed', String(Math.abs(settings.shape - index) < 0.05))); return button; }));
const touches = h('div', { class: 'touches', role: 'group', 'aria-label': 'How it is touched' }, ...TOUCHES.map(touch => { const button = h('button', { title: touch.says, onClick: () => { change({ touch: touch.id }); tap(); } }, touch.name); paints.push(() => button.setAttribute('aria-pressed', String(settings.touch === touch.id))); return button; }));
function tap() { off('tap'); on('tap', home, 0.8); const id = down.get('tap'); setTimeout(() => { if (down.get('tap') === id) off('tap', home); }, 700); }
const chosen = h('select', { 'aria-label': 'Object to start from', onChange: () => { const preset = PRESETS[Number(chosen.value)]; if (!preset) return; home = preset.note; octave = Math.max(24, Math.min(84, Math.floor(preset.note / 12) * 12 - (preset.note % 12 < 3 ? 12 : 0))); drawKeys(); change({ ...preset.settings, level: settings.level }); tap(); } }, h('option', { value: '' }, 'Start from'), ...PRESETS.map((preset, index) => h('option', { value: String(index) }, preset.name)));
paints.push(() => { const same = PRESETS.findIndex(preset => (Object.keys(preset.settings) as Array<keyof Settings>).every(key => key === 'level' || preset.settings[key] === settings[key])); chosen.value = same < 0 ? '' : String(same); });
const find = h('button', { title: 'An object nobody has described', onClick: () => {
  const some = (low: number, high: number, lean = 1) => low + (high - low) * Math.random() ** lean, touch = TOUCHES[Math.random() < 0.55 ? 0 : Math.floor(Math.random() * 4)].id;
  change({ touch, shape: some(0, SHAPES.length - 1), stretch: Math.random() < 0.6 ? 0 : some(-0.3, 0.3), ring: some(0.4, 9, 1.7), dull: some(0.1, 0.8), hard: some(0.1, 0.95), place: some(0.06, 0.5), scrape: some(0, 0.6, 2), give: Math.random() < 0.7 ? 0 : some(0, 0.6), rattle: Math.random() < 0.75 ? 0 : some(0.2, 1), body: some(0, 0.8), size: some(0.1, 0.9), damper: some(0, 0.8) });
  tap();
} }, 'Find an Object');

// ---- the keys
const keys = new Map<number, HTMLElement>(), board = h('div', { class: 'keys', role: 'group', 'aria-label': 'Keys' }), NAMES = ['C', 'C sharp', 'D', 'D sharp', 'E', 'F', 'F sharp', 'G', 'G sharp', 'A', 'A sharp', 'B'];
function drawKeys() {
  letGo(); keys.clear();
  const made: HTMLElement[] = [];
  let white = 0;
  for (let note = octave; note <= octave + 24; note++) {
    const black = [1, 3, 6, 8, 10].includes(note % 12), key = h('button', { class: black ? 'black' : 'white', tabindex: note === octave ? '0' : '-1', 'aria-label': `${NAMES[note % 12]} ${Math.floor(note / 12) - 1}` });
    key.style.setProperty('--at', String(white)); if (!black) white++;
    key.dataset.note = String(note); keys.set(note, key); made.push(key);
  }
  board.replaceChildren(...made); lower.disabled = octave <= 24; higher.disabled = octave >= 84;
}
const under = (event: PointerEvent) => { const found = document.elementFromPoint(event.clientX, event.clientY); return found instanceof HTMLElement && board.contains(found) && found.dataset.note ? found : null; };
const fingers = new Map<number, number>();
board.addEventListener('pointerdown', event => { const key = under(event); if (!key) return; event.preventDefault(); board.setPointerCapture(event.pointerId); const note = Number(key.dataset.note), box = key.getBoundingClientRect(); fingers.set(event.pointerId, note); on(`finger ${event.pointerId}`, note, 0.4 + 0.6 * Math.max(0, Math.min(1, (event.clientY - box.top) / box.height))); });
board.addEventListener('pointermove', event => { const was = fingers.get(event.pointerId); if (was === undefined) return; const key = under(event), note = Number(key?.dataset.note); if (!key || note === was) return; off(`finger ${event.pointerId}`, was); fingers.set(event.pointerId, note); on(`finger ${event.pointerId}`, note, 0.75); });
for (const name of ['pointerup', 'pointercancel'] as const) board.addEventListener(name, event => { const note = fingers.get(event.pointerId); fingers.delete(event.pointerId); off(`finger ${event.pointerId}`, note); });
board.addEventListener('keydown', event => {
  const note = Number((event.target as HTMLElement).dataset.note), step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
  if (step) { const to = keys.get(note + step); if (to) { event.preventDefault(); (event.target as HTMLElement).tabIndex = -1; to.tabIndex = 0; to.focus(); } }
  else if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) { event.preventDefault(); on(`key ${note}`, note, 0.8); }
});
board.addEventListener('keyup', event => { const note = Number((event.target as HTMLElement).dataset.note); if (event.key === 'Enter' || event.key === ' ') off(`key ${note}`, note); });
const lower = h('button', { 'aria-label': 'Lower keys', onClick: () => { octave -= 12; drawKeys(); } }, 'Lower'), higher = h('button', { 'aria-label': 'Higher keys', onClick: () => { octave += 12; drawKeys(); } }, 'Higher');
// The computer's keyboard as a piano, by where its keys are, whatever is printed on them.
const TYPED = ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK', 'KeyO', 'KeyL', 'KeyP', 'Semicolon'];
const typed = new Map<string, number>();
addEventListener('keydown', event => { const at = TYPED.indexOf(event.code); if (at < 0 || event.repeat || event.ctrlKey || event.metaKey || event.altKey || (event.target instanceof HTMLElement && event.target.closest('select, input[type=text]'))) return; typed.set(event.code, octave + at); on(event.code, octave + at, 0.8); });
addEventListener('keyup', event => { off(event.code, typed.get(event.code)); });

const midi = h('button', { hidden: framed || !('requestMIDIAccess' in navigator), onClick: async () => {
  try {
    const access = await navigator.requestMIDIAccess(), listen = () => { for (const input of access.inputs.values()) input.onmidimessage = ({ data }) => { if (!data) return; const [status, note, velocity] = data, kind = status & 0xf0; if (kind === 0x90 && velocity) on(`midi ${note}`, note, velocity / 127); else if (kind === 0x80 || kind === 0x90) off(`midi ${note}`, note); }; };
    listen(); access.onstatechange = listen; midi.hidden = true; say(access.inputs.size ? 'Your MIDI keyboard plays it.' : 'Plug in a MIDI keyboard and play.');
  } catch { say('This browser was not allowed to use MIDI.'); }
} }, 'Use a MIDI Keyboard');

// ---- taking sounds away
const lasts = () => (settings.touch === 'bow' || settings.touch === 'blow' ? 1.5 : 4);
async function wav(note: number, velocity: number, most = 12) {
  await new Promise(resolve => setTimeout(resolve, 20));
  return wavOf(strike({ ...settings, level: 1 }, note, velocity, lasts(), Math.min(most, lasts() + settings.ring + 1)));
}
const name = () => (chosen.value ? PRESETS[Number(chosen.value)].name : 'Struck');
const saveOne = h('button', { onClick: async () => { say('Making the sound.'); download(new Blob([await wav(home, 0.85)], { type: 'audio/wav' }), `${name()}.wav`); say('Saved. In Discobot it can go on a drum, or on a lane as a sample.'); } }, 'Save as WAV');
const copy = h('button', { onClick: () => { const link = `${location.origin}${location.pathname}${writeLink(settings)}`; navigator.clipboard.writeText(link).then(() => say('Link copied. It opens this object for anyone.'), () => say('The link could not be copied in this browser.')); } }, 'Copy Link');
const drumLane = h('select', { 'aria-label': 'Drum to send it to' }, ...[['kick', 'Kick'], ['snare', 'Snare'], ['clap', 'Clap'], ['closedHH', 'Closed Hat'], ['openHH', 'Open Hat'], ['snare2', 'Low Tom'], ['ride', 'High Tom'], ['crash', 'Cymbal']].map(([id, label]) => h('option', { value: id }, label)));
const toDrum = h('button', { onClick: async () => { say('Making the sound.'); const data = await wav(home, 0.85, 6); say(guest?.sendSounds([{ name: `${name()}.wav`, lane: drumLane.value, data }]) ? 'Discobot is asking where to put it.' : 'Discobot is not ready for sounds yet.'); } }, 'Send to Drum');
const lanes = h('div', { class: 'lanes', role: 'group', 'aria-label': 'Lanes it plays' });
function drawLanes() {
  const playing = guest?.playing() ?? [];
  lanes.replaceChildren(h('span', {}, 'Play lane'), ...(guest?.lanes() ?? []).map(lane => h('button', { 'aria-pressed': String(playing.includes(lane.id)), title: lane.name, 'aria-label': `Play ${lane.name}`, onClick: () => guest!.choose(playing.includes(lane.id) ? playing.filter(id => id !== lane.id) : [...playing, lane.id]) }, lane.id.slice(6))));
}

function paint() { for (const one of paints) one(); }
document.documentElement.classList.toggle('framed', framed);
app.append(
  h('header', {}, h('h1', {}, 'Struck'), chosen, find, framed ? lanes : h('p', { class: 'about' }, 'An instrument made of things that ring. Its sound is worked out from their shape, and it can join the rack in ', h('a', { href: 'https://iw978599.github.io/discobot/' }, 'Discobot'), '.')),
  h('section', { class: 'bench', 'aria-label': 'The object' }, canvas, stops),
  h('section', { class: 'play', 'aria-label': 'Play it' }, lower, board, higher),
  h('div', { class: 'controls' },
    h('section', { 'aria-labelledby': 'c-object' }, h('h2', { id: 'c-object' }, 'What it is'), slider('shape', 'Shape', 'Slide between shapes for objects that do not exist', shapeWords), slider('stretch', 'Overtones', 'Pushes the overtones apart, or pulls them together', value => (Math.abs(value) < 0.005 ? 'as they are' : value > 0 ? `${Math.round(value * 100)}% wider` : `${Math.round(-value * 100)}% closer`)), slider('ring', 'Ring', 'How long it goes on', value => `${value.toFixed(value < 1 ? 2 : 1)} s`), slider('dull', 'Dullness', 'How soon the high overtones die away'), slider('give', 'Give', 'A hard hit starts sharp and settles')),
    h('section', { 'aria-labelledby': 'c-touch' }, h('h2', { id: 'c-touch' }, 'What touches it'), touches, slider('hard', 'Hardness', 'Felt to steel, or how close the bow and the breath press'), slider('place', 'Place', 'From the edge to the middle. Pressing the object sets it too', value => (value > 0.48 ? 'middle' : value < 0.04 ? 'edge' : `${Math.round(value * 200)}% in`)), slider('scrape', 'Scrape', 'The noise of the touch itself'), slider('damper', 'Damper', 'How firmly letting go stops it')),
    h('section', { 'aria-labelledby': 'c-around' }, h('h2', { id: 'c-around' }, 'What is around it'), slider('body', 'Box', 'How much of the sound goes through a box'), slider('size', 'Box size', 'From a matchbox to a wardrobe', value => ['matchbox', 'cigar box', 'guitar', 'cello', 'wardrobe'][Math.min(4, Math.floor(value * 5))]), slider('rattle', 'Rattle', 'Something loose against it'), slider('level', 'Level', 'How loud it is'))),
  h('footer', {}, saveOne, framed ? h('span', { class: 'pair' }, toDrum, drumLane) : null, copy, midi, status, framed ? null : h('a', { href: 'https://github.com/iw978599/discobot-struck' }, 'Source')));
drawKeys(); paint();
if (framed) guest = join(engine, { get: () => settings, set: state => change(readSettings(state, PRESETS[0].settings), false), onHello: () => undefined, onLanes: drawLanes, onNote: (note, velocity) => picture.hit(note, velocity), say });
addEventListener('hashchange', () => { const linked = readLink(location.hash); if (linked) change(linked); });
const draw = () => { requestAnimationFrame(draw); picture.draw(settings, Math.max(engine.loud, guest?.playing().length ? 0.2 : 0)); };
draw();
// For the browser tests.
Object.assign(window, { struck: engine });
document.documentElement.dataset.ready = 'true';
