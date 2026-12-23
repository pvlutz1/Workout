import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSound } from '../docs/js/sound.js';

// Stands in for the iPhone's sound system. `interrupt()` does what another
// app does when it takes over: the old context never starts again.
function fakePhone() {
  const phone = { contexts: [], audioSession: { type: 'auto' }, changes: 0 };
  phone.AudioContext = class extends EventTarget {
    constructor() {
      super();
      this.state = 'suspended';
      this.typeWhenMade = phone.audioSession.type;
      phone.contexts.push(this);
    }

    resume() {
      if (this.stuck) return new Promise(() => {});
      this.state = 'running';
      this.dispatchEvent(new Event('statechange'));
      return Promise.resolve();
    }

    close() {
      this.state = 'closed';
      return Promise.resolve();
    }

    interrupt() {
      this.stuck = true;
      this.state = 'interrupted';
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
  const { sound, contexts } = fakePhone();
  await sound.unlock('ambient');
  await sound.unlock('playback');
  assert.equal(contexts.at(-1).typeWhenMade, 'playback');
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
