// Compares three ways to be heard over music, also while another app is on the
// screen. Only an iPhone can answer that, so each way reports what it did.
import { HUM, makeBeepTrack } from '../core/beep-track.js';
import { formatClock } from '../core/format.js';
import { button, make } from '../dom.js';

const TOTAL_SEC = 60;
const EVERY_SEC = 5;
const LOUDNESS = 0.8;
const BEEP = { hertz: 1100, seconds: 0.3 };
const TIMES = Array.from({ length: TOTAL_SEC / EVERY_SEC - 1 }, (_, index) => (index + 1) * EVERY_SEC);

const setType = (type) => {
  if (navigator.audioSession) navigator.audioSession.type = type;
};

// Each way starts from a tap, under 'ambient' so that music isn't stopped, and
// becomes 'playback' once it runs (SPEC.md section 6). All beeps are handed over
// at the start, because the page may sleep. `position` is how far the sound got.

function engineWay(note) {
  const context = new AudioContext();
  let startedAt = null;
  const tone = (hertz, loudness, from, to) => {
    const source = new OscillatorNode(context, { frequency: hertz });
    source.connect(new GainNode(context, { gain: loudness })).connect(context.destination);
    source.start(from);
    source.stop(to);
  };
  context.addEventListener('statechange', () => {
    note(`sound ${context.state}`);
    if (context.state !== 'running') return;
    setType('playback');
    if (startedAt !== null) return;
    startedAt = context.currentTime;
    tone(HUM.hertz, HUM.loudness, startedAt, startedAt + TOTAL_SEC);
    for (const atSec of TIMES) tone(BEEP.hertz, LOUDNESS, startedAt + atSec, startedAt + atSec + BEEP.seconds);
  });
  context.resume().catch((error) => note(error.name));
  return {
    position: () => (startedAt === null ? 0 : context.currentTime - startedAt),
    stop: () => { context.close().catch(() => {}); },
  };
}

function trackWay(note) {
  const beeps = TIMES.map((atSec) => ({ atSec, ...BEEP }));
  const address = URL.createObjectURL(new Blob([makeBeepTrack({ totalSec: TOTAL_SEC, beeps, loudness: LOUDNESS })], { type: 'audio/wav' }));
  const audio = new Audio(address);
  audio.addEventListener('playing', () => {
    note('sound playing');
    setType('playback');
  });
  audio.addEventListener('pause', () => note('sound paused'));
  audio.addEventListener('error', () => note('sound failed'));
  audio.play().catch((error) => note(error.name));
  return {
    position: () => audio.currentTime,
    stop() {
      audio.pause();
      URL.revokeObjectURL(address);
    },
  };
}

function voiceWay(note) {
  let said = 0;
  const say = (words) => {
    const speech = new SpeechSynthesisUtterance(words);
    speech.lang = 'en-US';
    speech.onstart = () => { said += 1; };
    speech.onerror = ({ error }) => note(`voice ${error}`);
    speechSynthesis.speak(speech);
  };
  speechSynthesis.cancel();
  say('Start');
  let next = 0;
  return {
    onTick(sec) {
      if (next >= TIMES.length || sec < TIMES[next]) return;
      while (next < TIMES.length && TIMES[next] <= sec) next += 1;
      say('Beep');
    },
    result: () => `Spoke ${said} times.`,
    stop: () => speechSynthesis.cancel(),
  };
}

const WAYS = [['1: sound engine', engineWay], ['2: sound track', trackWay], ['3: voice', voiceWay]];

export function setUpSoundWays() {
  const area = document.getElementById('sound-ways');
  const status = make('p', { role: 'status' });
  let running = null;

  function start(name, makeWay, output) {
    finish();
    const startedAt = Date.now();
    const seconds = () => (Date.now() - startedAt) / 1000;
    const changes = [];
    const test = { name, output, seconds, changes, awakeAway: 0, awaySec: 0, leftAt: null };
    test.note = (text) => { if (running === test) changes.push(`${formatClock(Math.floor(seconds()))} ${text}`); };
    running = test;
    output.textContent = '';
    setType('ambient');
    try {
      test.way = makeWay(test.note);
    } catch (error) {
      test.note(error.name);
    }
    test.timer = setInterval(tick, 1000);
    tick();
  }

  function tick() {
    const sec = running.seconds();
    if (sec >= TOTAL_SEC) {
      finish();
      return;
    }
    if (document.hidden) running.awakeAway += 1;
    running.way?.onTick?.(sec);
    status.textContent = `Way ${running.name}, ${formatClock(Math.ceil(TOTAL_SEC - sec))} left`;
  }

  function finish() {
    if (!running) return;
    const { name, way, output, changes, timer, awakeAway, leftAt } = running;
    const sec = Math.min(TOTAL_SEC, running.seconds());
    const awaySec = running.awaySec + (leftAt === null ? 0 : sec - leftAt);
    const reached = way?.result?.() ?? `Sound reached ${Math.round(way?.position?.() ?? 0)} of ${Math.round(sec)} s.`;
    clearInterval(timer);
    running = null;
    way?.stop();
    status.textContent = `Way ${name} is done`;
    output.textContent = `Away ${Math.round(awaySec)} s, awake for ${awakeAway} of them. ${reached} ${changes.join(', ')}`;
  }

  document.addEventListener('visibilitychange', () => {
    if (!running) return;
    const sec = Math.min(TOTAL_SEC, running.seconds());
    if (document.hidden) {
      running.leftAt = sec;
      running.note('left');
    } else if (running.leftAt !== null) {
      running.awaySec += sec - running.leftAt;
      running.leftAt = null;
      running.note('back');
      tick();
    }
  });

  area.append(status, ...WAYS.flatMap(([name, makeWay]) => {
    const output = make('p', { class: 'note' });
    return [button(`Start way ${name}`, () => start(name, makeWay, output), 'button secondary'), output];
  }), button('Stop', finish, 'button secondary'));

  return { stopEarly: finish };
}
