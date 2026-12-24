import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSound } from '../docs/js/sound.js';

// Stands in for the iPhone's sound system. `interrupt()` does what another app
// does when it takes over. By default the old context never starts again.
function fakePhone() {
  const phone = { contexts: [], audioSession: { type: 'auto' }, changes: 0, ms: 0 };
  phone.AudioContext = class extends EventTarget {
    constructor() {
      super();
      this.state = 'suspended';
      this.currentTime = 0;
      this.typeWhenMade = phone.audioSession.type;
      phone.contexts.push(this);
    }

    change(state) {
      this.state = state;
      this.dispatchEvent(new Event('statechange'));
      return Promise.resolve();
    }

    resume() {
      if (this.isDead) return new Promise(() => {});
      this.standsStill = false;
      return this.change('running');
    }

    suspend() { return this.change('suspended'); }

    close() { return this.change('closed'); }

    interrupt({ isDead = true } = {}) {
      this.isDead = isDead;
      this.change('interrupted');
    }
  };
  phone.sound = createSound({
    AudioContext: phone.AudioContext,
    audioSession: phone.audioSession,
    onChange: () => { phone.changes += 1; },
    resumeWaitMs: 5,
    now: () => phone.ms,
  });
  // Lets time pass, checking as often as the player does.
  phone.pass = async (ms) => {
    for (const end = phone.ms + ms; phone.ms < end;) {
      phone.ms += 100;
      const context = phone.contexts.at(-1);
      if (context.state === 'running' && !context.standsStill) context.currentTime += 0.1;
      await phone.sound.check();
    }
  };
  return phone;
}

test('sound that stayed off after another app starts again without a tap', async () => {
  const phone = fakePhone();
  await phone.sound.unlock('ambient');
  await phone.pass(2000);
  phone.contexts[0].interrupt({ isDead: false });
  assert.equal(phone.sound.isReady(), false);
  await phone.pass(1500);
  assert.equal(phone.sound.isReady(), true);
  assert.equal(phone.contexts.length, 1);
});

test('sound that says it runs but stands still is noticed and started again', async () => {
  const phone = fakePhone();
  await phone.sound.unlock('ambient');
  await phone.pass(2000);
  phone.contexts[0].standsStill = true;
  await phone.pass(4000);
  assert.equal(phone.contexts[0].standsStill, false);
  assert.equal(phone.sound.isReady(), true);
});

test('sound that works is left alone', async () => {
  const phone = fakePhone();
  await phone.sound.unlock('ambient');
  const before = phone.changes;
  await phone.pass(5000);
  assert.equal(phone.changes, before);
});

test('beeping in silent mode never starts by itself, because that stops the music', async () => {
  const phone = fakePhone();
  await phone.sound.unlock('playback');
  phone.contexts[0].interrupt({ isDead: false });
  await phone.pass(3000);
  assert.equal(phone.sound.isReady(), false);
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
