// Beeps made by the browser itself, so there are no sound files to load.
const TONES = {
  count: { hertz: 880, seconds: 0.12 },
  change: { hertz: 1320, seconds: 0.5 },
  finish: { hertz: 1320, seconds: 1.2 },
};

export function createSound() {
  let context = null;
  const playing = new Set();

  return {
    // Must be called from a tap, or the iPhone keeps the sound off.
    // 'ambient' mixes with music. 'playback' ignores silent mode.
    async unlock(mode) {
      if (navigator.audioSession) navigator.audioSession.type = mode;
      try {
        context ??= new AudioContext();
        await context.resume();
      } catch {
        // isReady() tells the screen.
      }
    },

    // iOS interrupts sound when the phone locks or takes a call.
    async wake() {
      if (context && context.state !== 'running') await context.resume().catch(() => {});
    },

    isReady: () => context?.state === 'running',

    // Stops everything playing or waiting to play.
    silence() {
      for (const tone of playing) tone.stop();
      playing.clear();
    },

    play(kind, delaySec = 0) {
      if (context?.state !== 'running') return;
      const { hertz, seconds } = TONES[kind];
      const start = context.currentTime + delaySec;
      const tone = new OscillatorNode(context, { frequency: hertz });
      const volume = new GainNode(context, { gain: 0 });
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime(0.8, start + 0.01);
      volume.gain.setValueAtTime(0.8, start + seconds - 0.03);
      volume.gain.linearRampToValueAtTime(0, start + seconds);
      tone.connect(volume).connect(context.destination);
      playing.add(tone);
      tone.addEventListener('ended', () => playing.delete(tone));
      tone.start(start);
      tone.stop(start + seconds);
    },
  };
}
