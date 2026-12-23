import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSound } from '../docs/js/sound.js';

// Stands in for the iPhone's sound system, following Safari's code: the music
// stops when the site's sound switches on under 'playback', but not when the
// type changes while the sound is already on. `interrupt()` does what another
// app does when it takes over. By default the old context never starts again.
function fakePhone() {
  const phone = { contexts: [], audioSession: { type: 'auto' }, changes: 0, isMusicPlaying: true };
  phone.AudioContext = class extends EventTarget {
    constructor() {
      super();
      this.state = 'suspended';
      phone.contexts.push(this);
    }

    resume() {
      if (this.stuck) return new Promise(() => {});
      if (!phone.isSoundOn && phone.audioSession.type === 'playback') phone.isMusicPlaying = false;
      phone.isSoundOn = true;
      this.state = 'running';
      this.dispatchEvent(new Event('statechange'));
      return Promise.resolve();
    }

    close() {
      this.state = 'closed';
      this.dispatchEvent(new Event('statechange'));
      return Promise.resolve();
    }

    interrupt({ stuck = true } = {}) {
      this.stuck = stuck;
      this.state = 'interrupted';
      phone.isSoundOn = false;
      this.dispatchEvent(new Event('statechange'));
    }
  };
  phone.sound = createSound({
    AudioContext: phone.AudioContext,
    audioSession: phone.audioSession,
    onChange: () => { phone.changes += 1; },
    resumeWaitMs: 5,
  });
  return phone;
}

test('turning the sound on keeps the music playing and still beeps in silent mode', async () => {
  const phone = fakePhone();
  await phone.sound.unlock('playback');
  assert.equal(phone.isMusicPlaying, true);
  assert.equal(phone.audioSession.type, 'playback');
});

test('coming back after starting music in another app keeps it playing', async () => {
  const phone = fakePhone();
  await phone.sound.unlock('playback');
  phone.contexts[0].interrupt({ stuck: false });
  await phone.sound.wake();
  assert.equal(phone.sound.isReady(), true);
  assert.equal(phone.isMusicPlaying, true);
  assert.equal(phone.audioSession.type, 'playback');
});

test('a tap after an interruption keeps the music playing', async () => {
  const phone = fakePhone();
  await phone.sound.unlock('playback');
  phone.contexts[0].interrupt();
  await phone.sound.unlock('playback');
  assert.equal(phone.isMusicPlaying, true);
  assert.equal(phone.audioSession.type, 'playback');
});

test('sound that the iPhone starts again by itself keeps the music playing', async () => {
  const phone = fakePhone();
  await phone.sound.unlock('playback');
  phone.contexts[0].interrupt({ stuck: false });
  await phone.contexts[0].resume();
  assert.equal(phone.isMusicPlaying, true);
  assert.equal(phone.audioSession.type, 'playback');
});

test('the quiet setting never ignores silent mode', async () => {
  const phone = fakePhone();
  await phone.sound.unlock('playback');
  await phone.sound.unlock('ambient');
  assert.equal(phone.audioSession.type, 'ambient');
});

test('a tap after an interruption starts fresh sound', async () => {
  const { sound, contexts } = fakePhone();
  await sound.unlock('playback');
  contexts[0].interrupt();
  assert.equal(sound.isReady(), false);
  await sound.unlock('playback');
  assert.equal(sound.isReady(), true);
  assert.equal(contexts[0].state, 'closed');
});

test('changing the sound setting starts fresh sound under the new setting', async () => {
  const { sound, contexts, audioSession } = fakePhone();
  await sound.unlock('ambient');
  await sound.unlock('playback');
  assert.equal(contexts.length, 2);
  assert.equal(audioSession.type, 'playback');
  assert.equal(contexts[0].state, 'closed');
});

test('a tap while sound works leaves it alone', async () => {
  const { sound, contexts } = fakePhone();
  await sound.unlock('playback');
  await sound.unlock('playback');
  assert.equal(contexts.length, 1);
});

test('coming back to the site never waits forever on interrupted sound', async () => {
  const { sound, contexts } = fakePhone();
  await sound.unlock('playback');
  contexts[0].interrupt();
  await sound.wake();
  assert.equal(sound.isReady(), false);
});

test('tells the screen when another app interrupts the sound', async () => {
  const phone = fakePhone();
  await phone.sound.unlock('playback');
  const before = phone.changes;
  phone.contexts[0].interrupt();
  assert.equal(phone.changes, before + 1);
});
