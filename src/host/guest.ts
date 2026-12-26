import type { Engine } from '../engine';

// Struck in Discobot's rack (Discobot's docs/GUEST_PROTOCOL.md): it plays the notes of any lanes it is given, sends
// each lane's sound back, and keeps its settings with the project.
export interface Lane { id: string; name: string }
export interface Hosted { lanes(): Lane[]; playing(): string[]; choose(ids: string[]): void; changed(): void; sendSounds(files: Array<{ name: string; lane: string; data: ArrayBuffer }>): boolean }
interface Page { get(): unknown; set(state: unknown): void; onHello(): void; onLanes(): void; onNote(note: number, velocity: number): void; say(text: string): void }

const partOf = (id: string) => { const lane = Number(/^synth:([1-5])$/.exec(id)?.[1]); return lane || null; };
export function join(engine: Engine, page: Page): Hosted {
  let host: Window | null = null, origin = '', latency = 120, sounding = false, lanes: Lane[] = [], held: string[] = [], wanted: string[] = [], late = 0, worst = 0, takesSounds = false;
  const ids = new Map<string, number>(); let next = 1000;
  const send = (message: Record<string, unknown>, transfer: Transferable[] = []) => host?.postMessage({ discobotGuest: 1, ...message }, { targetOrigin: origin, transfer });
  const stream = () => { if (!host || !engine.context) return; engine.stream(sounding ? [0, ...held.map(partOf).filter(part => part !== null)] : [], (part, block) => send({ type: 'audio', ...block, ...(part ? { source: `synth:${part}` } : {}) }, [block.left.buffer, block.right.buffer])); };
  const begin = () => engine.ready().then(() => { stream(); if (engine.context!.state !== 'running') setTimeout(() => { if (engine.context!.state !== 'running') page.say('Press anywhere in Struck once to let it sound.'); }, 1500); }, () => page.say('The sound could not be started in this browser.'));
  const ask = () => send({ type: 'selectNotes', sources: wanted.map(id => ({ id, mode: 'play' })) });
  const notes = (source: string, events: unknown[]) => {
    const part = partOf(source);
    if (!part || !held.includes(source) || !engine.context) return;
    for (const event of events.slice(0, 200) as any[]) {
      if (!event || typeof event !== 'object' || !Number.isFinite(event.wall)) continue;
      const time = engine.timeAt(event.wall - latency), key = `${part}:${event.id}`;
      if (event.kind === 'off') { const id = ids.get(key); if (id) engine.play({ kind: 'off', id, time }, part); ids.delete(key); continue; }
      if ((event.kind !== 'note' && event.kind !== 'on') || !(event.note >= 0 && event.note <= 127) || !(event.velocity > 0)) continue;
      const id = next++;
      if (event.kind === 'on') ids.set(key, id);
      else if (time < engine.now) { worst = Math.max(worst, (engine.now - time) * 1000); if (++late >= 4) { send({ type: 'notesLate', ms: Math.round(worst) }); late = worst = 0; } } else late = 0;
      engine.play({ kind: 'on', id, note: event.note, velocity: Math.min(1, event.velocity), time, ...(event.kind === 'note' ? { seconds: Math.max(0.01, Math.min(60, Number(event.durationMs) / 1000 || 0.1)) } : {}) }, part);
      setTimeout(() => page.onNote(event.note, event.velocity), Math.max(0, event.wall - performance.timeOrigin - performance.now()));
    }
  };
  addEventListener('message', event => {
    const data = event.data;
    if (event.source !== parent || !data || typeof data !== 'object') return;
    if (host && event.origin !== origin) return;
    if (data.discobotImport === 1) { if (data.type === 'ready') takesSounds = true; else if (data.type === 'done') page.say(data.imported ? 'The sounds are on the drum lanes.' : 'No sounds were used.'); else if (data.type === 'error') page.say(String(data.message ?? '').slice(0, 200)); return; }
    if (data.discobotGuest !== 1) return;
    if (data.type === 'hello') { const first = !host; host = parent; origin = event.origin; if (Number.isFinite(data.latencyMs)) latency = Math.max(0, Math.min(1000, data.latencyMs)); if (first) page.onHello(); return; }
    if (!host) return;
    if (data.type === 'transport' && data.playing) void begin();
    else if (data.type === 'audio') { sounding = data.on === true; if (sounding) void begin(); else stream(); }
    else if (data.type === 'getState') send({ type: 'state', id: data.id, state: { settings: page.get(), lanes: wanted } });
    else if (data.type === 'setState') { const state = data.state ?? {}; page.set(state.settings); wanted = (Array.isArray(state.lanes) ? state.lanes : []).filter((id: unknown) => typeof id === 'string' && partOf(id)).slice(0, 5); ask(); }
    else if (data.type === 'sources') { lanes = (Array.isArray(data.sources) ? data.sources : []).filter((item: any) => partOf(String(item?.id))).map((item: any) => ({ id: item.id, name: String(item.name ?? item.id).slice(0, 60) })); page.onLanes(); if (wanted.length && !held.length) ask(); }
    else if (data.type === 'notesSelected') { held = (Array.isArray(data.sources) ? data.sources : []).filter((item: any) => item?.mode === 'play' && partOf(String(item.id))).map((item: any) => item.id); page.onLanes(); if (held.length) void begin(); else stream(); }
    else if (data.type === 'offerNotes' && partOf(String(data.source))) { wanted = [...new Set([...wanted, data.source])]; ask(); send({ type: 'stateChanged' }); }
    else if (data.type === 'notes' && Array.isArray(data.events)) notes(String(data.source), data.events);
    else if (data.type === 'notesStop' && engine.context) { const time = Number.isFinite(data.wall) ? engine.timeAt(data.wall - latency) : engine.now; if (data.source === null) for (let part = 1; part <= 5; part++) engine.hush(part, time); else { const part = partOf(String(data.source)); if (part) engine.hush(part, time); } }
  });
  // A browser that would not start the sound by itself will for a press or a key.
  for (const kind of ['pointerdown', 'keydown']) addEventListener(kind, () => { if (engine.context && engine.context.state !== 'running') void engine.context.resume().catch(() => undefined); }, true);
  // The first word goes to whoever framed this page; nothing private is in it.
  parent.postMessage({ discobotGuest: 1, type: 'ready', name: 'Struck', features: ['transport', 'state', 'audio', 'notes'] }, '*');
  return {
    lanes: () => lanes, playing: () => held,
    choose(chosen) { wanted = chosen; ask(); send({ type: 'stateChanged' }); },
    changed: () => send({ type: 'stateChanged' }),
    sendSounds(files) { if (!host || !takesSounds) return false; host.postMessage({ discobotImport: 1, type: 'sounds', v: 1, from: 'Struck', files: files.map(file => ({ ...file, mime: 'audio/wav' })) }, { targetOrigin: origin, transfer: files.map(file => file.data) }); return true; },
  };
}
