// Short beeps made by the phone itself (no sound files).
// Phones only allow sound after a tap, so unlockSound() must be called inside a tap handler.
let audioCtx = null;

export function unlockSound() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    audioCtx.resume();
  } catch (e) { /* no sound on this browser: the sample still works */ }
}

function tone(freq, at, len, vol) {
  if (!audioCtx) return;
  const t = audioCtx.currentTime + at;
  const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(t);
  osc.stop(t + len + 0.03);
}

// "The composition is right": two rising notes.
export const ding = () => { tone(880, 0, 0.22, 0.5); tone(1320, 0.13, 0.22, 0.5); };
// Shutter: two quick clicks.
export const click = () => { tone(1500, 0, 0.06, 0.6); tone(1500, 0.12, 0.06, 0.6); };

// A plain beep of a chosen pitch and length (progress sounds in sample B).
export function beep(freq = 880, durationMs = 150) {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
  osc.frequency.value = freq;
  gain.gain.value = 0.3;
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + durationMs / 1000);
}
