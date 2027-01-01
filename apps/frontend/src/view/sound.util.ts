import type { SettingsVm } from '../vm/settings.vm.ts';
import type { Play, Sound } from '../vm/sounds.model.ts';

// Notes as [frequency in Hz, length in seconds], played one after another.
// Made in the browser, so there are no audio files to download.
const NOTES: Record<Sound, [number, number][]> = {
  start: [
    [392, 0.08],
    [523, 0.08],
    [659, 0.12],
  ],
  move: [[330, 0.05]],
  capture: [
    [294, 0.04],
    [165, 0.08],
  ],
  check: [
    [659, 0.06],
    [880, 0.1],
  ],
  lowTime: [
    [988, 0.07],
    [0, 0.05],
    [988, 0.07],
  ],
  wrong: [
    [196, 0.1],
    [147, 0.16],
  ],
  win: [
    [523, 0.1],
    [659, 0.1],
    [784, 0.1],
    [1047, 0.25],
  ],
  loss: [
    [392, 0.14],
    [330, 0.14],
    [262, 0.3],
  ],
  draw: [
    [440, 0.12],
    [440, 0.2],
  ],
};
const VOLUME = 0.06;
const TOO_LATE_MS = 300;

let context: AudioContext | undefined;

const wake = async () => {
  context ??= new AudioContext();
  await context.resume();
  return context;
};

// Browsers allow sound only after a click, and Safari only from inside one.
window.addEventListener('click', () => void wake());

const sing = async (sound: Sound) => {
  const askedAt = performance.now();
  const ctx = await wake();
  // Waited for the first click: the move is long over.
  if (performance.now() - askedAt > TOO_LATE_MS) return;
  let at = ctx.currentTime;
  for (const [frequency, seconds] of NOTES[sound]) {
    const note = new OscillatorNode(ctx, { type: 'square', frequency });
    const gain = new GainNode(ctx, { gain: VOLUME });
    gain.gain.setValueAtTime(VOLUME, at);
    // Fades out, because a sudden stop clicks.
    gain.gain.linearRampToValueAtTime(0, at + seconds);
    note.connect(gain).connect(ctx.destination);
    note.start(at);
    at += seconds;
    note.stop(at);
  }
};

export const player =
  (settings: SettingsVm): Play =>
  (sound) => {
    if (settings.sound.peek()) void sing(sound);
  };
