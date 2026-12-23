import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createScreenLock } from '../docs/js/wake-lock.js';

// Stands in for the phone, which a desktop test can't have.
function fakePhone({ refuse = false } = {}) {
  const page = new EventTarget();
  page.visibilityState = 'visible';
  const phone = {
    page,
    refuse,
    held: 0,
    wakeLock: {
      async request() {
        if (phone.refuse) throw new Error('NotAllowedError');
        phone.held += 1;
        const lock = new EventTarget();
        lock.released = false;
        lock.release = async () => {
          if (lock.released) return;
          lock.released = true;
          phone.held -= 1;
          lock.dispatchEvent(new Event('release'));
        };
        phone.latest = lock;
        return lock;
      },
    },
    show(state) {
      page.visibilityState = state;
      page.dispatchEvent(new Event('visibilitychange'));
    },
  };
  return phone;
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

function start(phone, options = {}) {
  const seen = [];
  const lock = createScreenLock({
    wakeLock: phone.wakeLock, page: phone.page, onChange: (on) => seen.push(on), ...options,
  });
  return { lock, seen };
}

test('reports on while held and lets go on stop', async () => {
  const phone = fakePhone();
  const { lock, seen } = start(phone);
  await lock.start();
  assert.equal(seen.at(-1), true);
  await lock.stop();
  assert.equal(phone.held, 0);
});

test('reports off when the phone has no wake lock', async () => {
  const phone = fakePhone();
  const { lock, seen } = start(phone, { wakeLock: undefined });
  await lock.start();
  assert.equal(seen.at(-1), false);
});

test('reports off when refused', async () => {
  const { lock, seen } = start(fakePhone({ refuse: true }));
  await lock.start();
  assert.equal(seen.at(-1), false);
});

test('reports off when lost, then asks again when the site is visible', async () => {
  const phone = fakePhone();
  const { lock, seen } = start(phone);
  await lock.start();
  phone.page.visibilityState = 'hidden';
  await phone.latest.release();
  assert.equal(seen.at(-1), false);
  phone.show('visible');
  await settle();
  assert.equal(seen.at(-1), true);
  assert.equal(phone.held, 1);
});

test('stopping while the request is still open leaves nothing held', async () => {
  const phone = fakePhone();
  const { lock, seen } = start(phone);
  const starting = lock.start();
  await lock.stop();
  await starting;
  await settle();
  assert.equal(phone.held, 0);
  assert.notEqual(seen.at(-1), true);
});

test('does not ask again after stop', async () => {
  const phone = fakePhone();
  const { lock } = start(phone);
  await lock.start();
  await lock.stop();
  phone.show('visible');
  await settle();
  assert.equal(phone.held, 0);
});
