# Struck

An instrument made of things that ring: https://iw978599.github.io/discobot-struck/

Choose what a thing is, what touches it and what is around it, and play it. There are no recordings and no oscillators
in the usual sense. Every object is forty ways of vibrating, at the pitches its shape gives them: a string, a tube, a
carved bar, a plain bar, a bell, a drumhead, a plate, or anything between two of those. A mallet, a pluck, a bow or
breath sets them going at the place you touch.

- **Play** by pressing the object (where you press is where it is touched), the keys, A to ; on a computer keyboard, or
  a MIDI keyboard.
- **Take it away** as a WAV of one note, or as a link that opens the same object.
- **In [Discobot](https://iw978599.github.io/discobot/)** it speaks the guest protocol: it plays the notes of any of the
  synth lanes, sends each lane's sound back to the mixer by itself, keeps its settings with each scene, and can send a
  sound straight to a drum. Discobot only lets pages from its own address join when they are on its list
  (`FIRST_PARTY_GUESTS`), and Struck is not on it: that is for Discobot's owner to decide.

## How it works

| Where | What |
|---|---|
| `src/sound/shapes.ts` | Each shape's modes, from the physics of it, and what lies between two shapes |
| `src/sound/voice.ts` | One object touched once: the modes, the mallet, pluck, bow and breath, the pitch give and the rattle |
| `src/sound/instrument.ts` | Ten voices, when notes start and stop, the box around them, and one note made for a file |
| `src/sound/worklet.ts` | The audio thread: one instrument for the page and one for each Discobot lane |
| `src/engine.ts` | The page's side of that, and the clock shared with Discobot |
| `src/host/guest.ts` | Being a guest in Discobot |

A mode is a point going round a shrinking circle, which is exact at any pitch and cannot run away. The tests measure the
sound itself: tuning against each shape's own pitch, how fast it dies, that bowing lasts and stops, and that no
combination of settings goes over full scale.

## Working on it

Node 22 or later. `npm ci`, `npm run dev`, `npm run typecheck`, `npm test`; `npm run test:browser` runs Playwright.
Pushing to `main` publishes once the checks pass.

GPL-3.0. The typeface is Familjen Grotesk (SIL Open Font License).
