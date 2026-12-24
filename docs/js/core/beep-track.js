// A sound file with beeps at set times, for playing ahead without the page having to wake up.
const SAMPLES_PER_SEC = 8000;
const FADE_SEC = 0.01;
const FULL = 32767;

// A tone nobody hears, so that the phone never counts the track as silent.
export const HUM = { hertz: 30, loudness: 0.0005 };

const wave = (hertz, sec) => Math.sin(2 * Math.PI * hertz * sec);

// beeps: [{ atSec, hertz, seconds }]. Returns the bytes of a WAV file.
export function makeBeepTrack({ totalSec, beeps, loudness }) {
  const length = Math.round(totalSec * SAMPLES_PER_SEC);
  const levels = new Float32Array(length);
  for (let at = 0; at < length; at += 1) levels[at] = HUM.loudness * wave(HUM.hertz, at / SAMPLES_PER_SEC);
  for (const { atSec, hertz, seconds } of beeps) {
    const first = Math.round(atSec * SAMPLES_PER_SEC);
    const count = Math.round(seconds * SAMPLES_PER_SEC);
    for (let step = 0; step < count && first + step < length; step += 1) {
      const sec = step / SAMPLES_PER_SEC;
      const fade = Math.min(1, sec / FADE_SEC, (seconds - sec) / FADE_SEC);
      levels[first + step] += loudness * fade * wave(hertz, sec);
    }
  }

  const bytes = new ArrayBuffer(44 + length * 2);
  const view = new DataView(bytes);
  const text = (at, letters) => [...letters].forEach((letter, index) => view.setUint8(at + index, letter.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + length * 2, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // plain samples
  view.setUint16(22, 1, true); // one channel
  view.setUint32(24, SAMPLES_PER_SEC, true);
  view.setUint32(28, SAMPLES_PER_SEC * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, length * 2, true);
  levels.forEach((level, at) => view.setInt16(44 + at * 2, Math.max(-1, Math.min(1, level)) * FULL, true));
  return bytes;
}
