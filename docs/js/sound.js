// Beeps made by the browser itself, so there are no sound files to load.
const TONES = {
  count: { hertz: 880, seconds: 0.12 },
  change: { hertz: 1320, seconds: 0.5 },
  finish: { hertz: 1320, seconds: 1.2 },
};

const LOUDNESS = { low: 0.2, medium: 0.45, high: 0.8 };

const RESUME_WAIT_MS = 1000;
const CHECK_EVERY_MS = 1000;

export function createSound({
  AudioContext = globalThis.AudioContext,
  audioSession = globalThis.navigator?.audioSession,
  onChange = () => {},
  resumeWaitMs = RESUME_WAIT_MS,
  now = Date.now,
} = {}) {
  let context = null;
  let currentMode = null;
  let loudness = LOUDNESS.high;
  let last = null; // the latest check: when, and where the sound clock was
  let isStuck = false; // says it runs, but its clock stands still
  const playing = new Set();

  const isReady = () => context?.state === 'running' && !isStuck;

  // After another app takes over the sound, resume() may never answer.
  async function resume() {
    try {
      await Promise.race([
        context.resume(),
        new Promise((resolve) => setTimeout(resolve, resumeWaitMs)),
      ]);
    } catch {
      // isReady() tells the screen.
    }
  }

  return {
    // Must be called from a tap, or the iPhone keeps the sound off.
    // 'ambient' plays along with music, but silent mode mutes it.
    // 'playback' ignores silent mode, but stops the music.
    async unlock(mode) {
      if (audioSession) audioSession.type = mode;
      if (context && (mode !== currentMode || !isReady())) {
        context.close().catch(() => {});
        context = null;
        playing.clear();
      }
      currentMode = mode;
      if (!context) {
        last = null;
        isStuck = false;
        try {
          context = new AudioContext();
        } catch {
          return;
        }
        const made = context;
        made.addEventListener('statechange', () => {
          if (made === context) onChange(); // else it was closed and replaced
        });
      }
      await resume();
    },

    // iOS interrupts sound when the phone locks or takes a call.
    async wake() {
      last = null;
      if (context && context.state !== 'running') await resume();
    },

    // Called often while the timer runs. After a visit to another app the sound
    // can stay off, or stand still, so this keeps trying to start it again. Not
    // under 'playback', where each try would stop the music.
    async check() {
      if (!context || currentMode !== 'ambient') return;
      const at = now();
      if (last && at - last.at < CHECK_EVERY_MS) return;
      const { state, currentTime } = context;
      isStuck = state === 'running' && last?.state === 'running' && currentTime === last.currentTime;
      last = { at, state, currentTime };
      if (isStuck) context.suspend().catch(() => {});
      if (!isReady()) await resume();
    },

    // What the browser reports, for finding out why nothing is heard.
    report() {
      const session = audioSession ? `${audioSession.type}, ${audioSession.state ?? 'state unknown'}` : 'not supported';
      return `Sound engine: ${context?.state ?? 'off'}. iPhone sound type: ${session}.`;
    },

    setVolume(volume) { loudness = LOUDNESS[volume]; },

    isReady,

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
      volume.gain.linearRampToValueAtTime(loudness, start + 0.01);
      volume.gain.setValueAtTime(loudness, start + seconds - 0.03);
      volume.gain.linearRampToValueAtTime(0, start + seconds);
      tone.connect(volume).connect(context.destination);
      playing.add(tone);
      tone.addEventListener('ended', () => playing.delete(tone));
      tone.start(start);
      tone.stop(start + seconds);
    },
  };
}
