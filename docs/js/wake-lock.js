// Keeps the screen on between start() and stop(), and reports through
// onChange(true or false) whether it is really being kept on.
export function createScreenLock({ wakeLock, page, onChange }) {
  let wanted = false;
  let current = null;
  let requesting = false;

  async function request() {
    if (!wanted || current || requesting) return;
    requesting = true;
    try {
      const lock = await wakeLock.request('screen');
      if (!wanted) {
        await lock.release();
        return;
      }
      current = lock;
      lock.addEventListener('release', () => {
        if (current !== lock) return;
        current = null;
        if (wanted) onChange(false);
      });
      onChange(true);
    } catch {
      if (wanted) onChange(false);
    } finally {
      requesting = false;
    }
  }

  // The phone drops the lock whenever the site is hidden.
  page.addEventListener('visibilitychange', () => {
    if (page.visibilityState === 'visible') request();
  });

  return {
    start() {
      wanted = true;
      return request();
    },
    async stop() {
      wanted = false;
      const lock = current;
      current = null;
      await lock?.release();
    },
  };
}
