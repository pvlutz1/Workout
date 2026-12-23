// Keeps the site on the phone for offline use, and offers new versions. It is
// loaded apart from app.js, so an update can still be offered and installed if
// a version of the app itself doesn't start.
const FILES_PREFIX = 'workout-site-files-';
const GIVE_UP_MS = 4000;
const JUST_OPENED_MS = 3000;

const container = navigator.serviceWorker;
const notice = document.getElementById('update');
const updateButton = document.getElementById('update-button');
let registration = null;
let isUpdating = false;

// The very first version also waits for a moment, but there is nothing to update.
const showNotice = () => { notice.hidden = !(registration?.waiting && registration.active); };

// Done when the new version is stored, or when that failed.
const settled = (worker) => new Promise((resolve) => {
  const check = () => {
    if (worker.state === 'installing') return;
    worker.removeEventListener('statechange', check);
    resolve(worker.state !== 'redundant');
  };
  worker.addEventListener('statechange', check);
  check();
});

// The page is loaded again as soon as the new version has taken over.
function useNewVersion() {
  if (isUpdating) return;
  isUpdating = true;
  container.addEventListener('controllerchange', () => location.reload(), { once: true });
  registration.waiting?.postMessage('use-this-version');
}

// An update stored the last time is used at once when the site is opened, so
// closing and opening the site is always enough. Not once a workout goes on.
const isJustOpened = () => performance.now() < JUST_OPENED_MS && !document.body.classList.contains('busy');

async function watchInstalling() {
  if (registration.installing) await settled(registration.installing);
  showNotice();
}

async function register() {
  if (registration || !container) return;
  // 'none' makes the browser look past its own copy, so an update isn't missed.
  registration = await container.register('sw.js', { updateViaCache: 'none' });
  registration.addEventListener('updatefound', watchInstalling);
  if (registration.waiting && registration.active && isJustOpened()) {
    useNewVersion();
    return;
  }
  await watchInstalling();
}

// 'current', 'ready', 'failed' or 'unavailable'.
export async function checkForUpdate() {
  if (!container) return 'unavailable';
  try {
    await register();
    await registration.update();
    const { installing } = registration;
    if (installing && !(await settled(installing))) return 'failed';
  } catch {
    return 'failed';
  }
  showNotice();
  return registration.waiting ? 'ready' : 'current';
}

export async function isReadyOffline() {
  try {
    return Boolean((await container.getRegistration())?.active) &&
      (await caches.keys()).some((name) => name.startsWith(FILES_PREFIX));
  } catch {
    return false;
  }
}

updateButton.addEventListener('click', () => {
  if (isUpdating) return;
  updateButton.disabled = true;
  updateButton.textContent = 'Updating…';
  setTimeout(() => location.reload(), GIVE_UP_MS);
  useNewVersion();
});

// The Home Screen site can stay open for days, so it looks each time it is
// opened or shown again.
register().catch((error) => console.warn(error));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkForUpdate();
});
