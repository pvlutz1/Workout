// Keeps every file of one version on the phone, so the site opens without a
// connection. A new version waits until the owner taps Update now or closes the
// site, and never mixes with the old one.

// Written by tools/build-offline.mjs. Don't change these by hand.
// <files>
const BUILD = '1.2.1-e8f206a5';
const FILES = {
  'app.webmanifest': 'sha256-W/Fx9FPvs628Bl8IfPB5ABr/E2uIJz2gFyASU93xzeE=',
  'css/app.css': 'sha256-vHaHRe0sgK0FuI6nvqFdl9gzfh1vxqtSWMm3ZLaGLf4=',
  'icons/icon-192.png': 'sha256-J5qZBe+EH3ul5daSJGUbdqSKDkLCNcuEczHvDt7XKTI=',
  'icons/icon-512.png': 'sha256-UQ420fOBvN1VwRNY1QaEw1zdIUtF0q/KE4J4e5Av5GI=',
  'icons/kettlebell-180.png': 'sha256-j4faHYhgrJg5uhd9yr1JTxs9hJZhmtWZbjZgmYaZ1+E=',
  'icons/kettlebell.svg': 'sha256-J7qh8/zLuJvSqmUQwlVGIhK3ji7ahAx7QHRkfxid2l4=',
  'index.html': 'sha256-oAknNAnQFBoM68EqF3uGIeO/1usReMpKsid2Z9wdDbQ=',
  'js/app.js': 'sha256-+zSNSBk0eyRC8u/oDHyv4g7YXJvngeljlsBrqLry4jM=',
  'js/core/ask-claude.js': 'sha256-P12vPBiIb/1IR2/ICz6I/wAKZoOV5P/QYmfBNsfDHBo=',
  'js/core/backup.js': 'sha256-g3Ljq4RKD7p9DQkei1XDDqqRGVk7i6bDwJNK0TMoBAg=',
  'js/core/charts.js': 'sha256-SZp18s4dvwOhAFGIkScNJjk/nx2R9lodPxgHoePdHqI=',
  'js/core/data-format.js': 'sha256-Efn6sCfQ2ze7cLZul+ER9xsmw3ki7/roplHvexhBFKs=',
  'js/core/days.js': 'sha256-ZvZ5xAVzlYow7C+VuOsCqpguYcuMooSa1iY6t9/Fre4=',
  'js/core/format.js': 'sha256-LgXTTStLjTI835JYcxLdPTyhBhFXgob3Xhi45ESUaSE=',
  'js/core/gpx-contents.js': 'sha256-8jokyGUQCGAtnGzE//FLO3M6b+VvQGhO3QyC7w8PzIY=',
  'js/core/gpx.js': 'sha256-+nCVVCZITves/xPcRbWVyJjsJqai1v3P1rPW3LdVg9Q=',
  'js/core/history.js': 'sha256-B/9IfpCZYD853x9lwlpma17JIRO9MVrv3mFrNFiJPlQ=',
  'js/core/library.js': 'sha256-BPtxpEz1d7CDLDdJkAxijTvSt/kOknKmK9YmwhWGrzc=',
  'js/core/open-mode.js': 'sha256-BWXCCSC0g/W3Nz3X2aXGsOApp44VWIMmC6O1+Vl+tPk=',
  'js/core/progress.js': 'sha256-V1JRnnANcVe3JvfwQqTvizqLlB6nAsHYY8sVAnOzDTQ=',
  'js/core/results.js': 'sha256-kFP0+pVxlMySOFpfz79emC7QdidiEETTUCVAC/utoks=',
  'js/core/route.js': 'sha256-gq5vRolGvMIjEWla40iAdvwK3mT2gp3HaADJ7+BcriA=',
  'js/core/rowing.js': 'sha256-KsDk8o6R9lATEjWiLa2vcrTNuyeFDzLwmvZGNwk4q3o=',
  'js/core/run.js': 'sha256-vYPNazyOcdJb+Is6Ov5JPE7wK0v110C/LE4Y6fd59FE=',
  'js/core/runs.js': 'sha256-brPCBkMOMLcTH6YmewRBm+nQJA4SSAH0ohpU1k/ecP0=',
  'js/core/session.js': 'sha256-ebrRnBi6oPsp2qyhsg7VC40BTMj3dmrxXn++0Fm+Ido=',
  'js/core/timer.js': 'sha256-6XH5q3F6ntE2fXLaPzpXsyMxEXqYpqBQESltvKsbuwo=',
  'js/core/widget.js': 'sha256-SgiWaZWMW2iLooK6FR5Rp77bB+ecVfFGjPZHt6bTiX0=',
  'js/core/workout.js': 'sha256-qgzzkZ179v7ben+uGu9tdLP/iUREMPAr6sq2Zh3RQ0E=',
  'js/data/database.js': 'sha256-nceE68R+aYkf8N8+UlWo4rFiGPwT/CKFIucb09pJj1E=',
  'js/data/drafts.js': 'sha256-pysqk2DM4OIVmQQMp0FjexCJAN3eOT7U4lmnsbzJQgQ=',
  'js/data/starter-library.js': 'sha256-k3MxE/Q4hEg3I8iMhRu0F0k9yjyCdHbMmOFj5Qb6KnU=',
  'js/data/store.js': 'sha256-PXEDXdCjtjh4D7ec6V3UPUbWs4HsAUuQFg6l7fwdhuk=',
  'js/dom.js': 'sha256-rgrs2dPiHcbGGMhdX+v4tWJPVuoBAnXTKoHuZnMQUu4=',
  'js/icons.js': 'sha256-rijpm7fTGcTvReJ45jborj6fBB2B8kuJOl/21pmo8iE=',
  'js/live-session.js': 'sha256-1JCUBPEIGHLUfNygJORKRqRpXYLtLdOVAc5Ft6etUKI=',
  'js/offline.js': 'sha256-+seEEeoDA1Ovx5CmEpoYCf7P6qI9c9G2C9/GUgpYU1o=',
  'js/router.js': 'sha256-0dzTKbBjWqAa9OjPlOL5jxEp1scA+4gmclW8hUNBFIA=',
  'js/screens/ask-claude.js': 'sha256-fN72mvstae51IqsOuS9+GlztkllAs+gY3/FqMJyJ3kw=',
  'js/screens/builder.js': 'sha256-WS6msfb/+OaYe289WfOo3gJX5pMQVH7r6wWBiVsVolk=',
  'js/screens/chart.js': 'sha256-CxRXfrlOjTQRyI5cJiNjlU97vCYjQWrcrXuCwTrw3ZI=',
  'js/screens/charts.js': 'sha256-60w9tMgpEh2BS8jrwBDEJku479RtxfKuKaQiUJyfAh4=',
  'js/screens/correct.js': 'sha256-gYbhuQUQzi7WjIxtJo7moTieqmSRXWoTxcQ7A1YBxkg=',
  'js/screens/drag.js': 'sha256-S3CTcMDU9foYk9Ozc6+xfrjW9IDfSuiiWAaOg8ECUag=',
  'js/screens/exercise-finder.js': 'sha256-tu5bXVT3TI0cEjbHng/a37mzyWX9OdqoYT3A0FuIDHo=',
  'js/screens/exercise-form.js': 'sha256-kbczBF+oHOXA3kj3gX2nMJfbupnNXtYWSWODb3H8rmM=',
  'js/screens/exercise.js': 'sha256-NRUXWSnjgNQUnXbcu8M8XhT+Nl/ov6f+fVJU8r6tYDk=',
  'js/screens/export-backup.js': 'sha256-mVyntxnNkbO/Yk/E40BeXLcsMv96Fp8jes2Q088MRfI=',
  'js/screens/fields.js': 'sha256-yd+qd1ok2oG/fp2evtXmdjBbtxmHmR7E1z25egQgUtA=',
  'js/screens/finish.js': 'sha256-V6Hj9+nnLlbsBNUEDOCWouTH1IzFpRonVIs18y0G7LM=',
  'js/screens/history.js': 'sha256-JfTHuQgCh3tVMQh5/pL6iz7u05F3Ck3aZZLYZ3YBftk=',
  'js/screens/library.js': 'sha256-0fRTksyuWzgwhvW2bazyl5qQ0wlkcXI3wlAin2HyLFs=',
  'js/screens/movement-picker.js': 'sha256-xvyYx0ZrYIhH87oHhbnLqWhri7BKJbXRosVoDJGqgME=',
  'js/screens/parts.js': 'sha256-cntlhOM0ZgzMSPUjJM3HXoEJyVNzTJlXX6+5EsXzR6I=',
  'js/screens/player.js': 'sha256-WjHYJvXNE5RdBe8E/rXV7LcahV8CLHL+n8xVZgHXu/A=',
  'js/screens/result-fields.js': 'sha256-SzQWCd3X4qVZPJM7unHufXVvNR9WvUBSsY8kD13gDco=',
  'js/screens/row-done.js': 'sha256-OyseXmeJxCklkv+b2QyuCyB1WZGqFMDwabu+5aySEM0=',
  'js/screens/row-fields.js': 'sha256-mIG+bNeKax0cUCQAFB5ed4LUDCrB0B6EQtGKr3Ux8eg=',
  'js/screens/rows.js': 'sha256-U4mhTqFqiwFdptGn3JKAfk5NS7WpJPVmll0GDekfhdg=',
  'js/screens/run-file.js': 'sha256-Q2DKOHvUFwKy1MIgEHrnBwDBdmRduLy2SCe7JB9cZi8=',
  'js/screens/run-form.js': 'sha256-RC5c2wpueGQLL7oCn1OzSpy0k4vV9TOTXLbo7shaZ9U=',
  'js/screens/run-import.js': 'sha256-Na1HBGvQWXi98tAB6N0kLFPh99ItQCj+8Gle2gTrBjI=',
  'js/screens/run-test.js': 'sha256-PI6pBjqaP2ZnZ5OF0G0ta/3qpPPWiHVQmr5bJp0OplU=',
  'js/screens/runs.js': 'sha256-R2oafIzKuVh871R+AU185Hi+PIEUkisieQ3Cft1vIdc=',
  'js/screens/sessions.js': 'sha256-wF6hJa4VT2vNxEOn8PDv5u90sYgUeKz4Dbw55xCi1XQ=',
  'js/screens/settings.js': 'sha256-v4wqPmtiHJZwcvHtuV05LO45FIlM8Hv/jiCoHM49B2Y=',
  'js/screens/start-workout.js': 'sha256-IAmR4rAKiypX3cI7k6ml6gVGca6l8inBJabtlPh1J/M=',
  'js/screens/timer-test.js': 'sha256-4kH7wQmdLtj3iIl+/OqCG7YASpx6ss0OjjyPIpk/sC0=',
  'js/screens/today.js': 'sha256-82VIF2VKyZmiQNYkno8Y3yYm0Rkp4mXyJo++Db5ufQ4=',
  'js/screens/voice-test.js': 'sha256-drxTbfNDTmCdpQhwqdQxnrPpvXcA7J8SpxhGMB+j4gA=',
  'js/screens/workout-edit.js': 'sha256-vtE98EzwdVcXkbiKEFeQjLBuS9b+p04t0d3JOd9v70c=',
  'js/screens/workout-item.js': 'sha256-Yp5rn99FVBYLnj7A368GJ1kJWV2Z4kOun6ZJ5Bd4eQg=',
  'js/screens/workouts.js': 'sha256-fCE/MiPtoQuLK0iLlOl4RxRuOJq2QrXsubnSf5g5xEs=',
  'js/sound.js': 'sha256-bEVbLvX5q7sah+Q7WBZHhwRQKo0ARjkAyZJgE5mhQps=',
  'js/version.js': 'sha256-Iq4LgLZ+YeHk2Si6L/B8Tz5n1SPt+g068tUMtVQ2vJ0=',
  'js/wake-lock.js': 'sha256-EBkpKQgCps3kROmj1ST23n6r/jCtugF1tH7HThVR5h4=',
  'js/widget-link.js': 'sha256-AcmzRCPZlZa9y49LQvphOkzC16dy3oagF/otmrspSrA=',
};
// </files>

const PREFIX = 'workout-site-files-';
const CACHE = PREFIX + BUILD;

// The checksum makes sure that every file belongs to this version. Just after a
// release the server can still send an old copy of some of them. Then nothing
// is installed, and the browser tries again later.
const ask = (path) => new Request(path, { cache: 'reload', integrity: FILES[path] });

async function store() {
  const cache = await caches.open(CACHE);
  try {
    await Promise.all(Object.keys(FILES).map(async (path) => {
      const response = await fetch(ask(path));
      if (!response.ok) throw new Error(`${path}: ${response.status}`);
      await cache.put(path, response);
    }));
  } catch (error) {
    await caches.delete(CACHE);
    throw error;
  }
}

async function dropOldVersions() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name)));
}

self.addEventListener('install', (event) => event.waitUntil(store()));
self.addEventListener('activate', (event) => event.waitUntil(dropOldVersions()));
self.addEventListener('message', ({ data }) => {
  if (data === 'use-this-version') self.skipWaiting();
});

// The phone may clear stored files when it runs out of space. They are then
// taken from the network and stored again.
async function answer(event, path) {
  const cache = await caches.open(CACHE);
  const stored = await cache.match(path);
  if (stored) return stored;
  event.waitUntil(fetch(ask(path)).then((response) => (response.ok ? cache.put(path, response) : null)).catch(() => {}));
  return fetch(event.request);
}

self.addEventListener('fetch', (event) => {
  const { method, url } = event.request;
  const root = new URL('./', self.location).href;
  if (method !== 'GET' || !url.startsWith(root)) return;
  const path = url.slice(root.length).replace(/[?#].*$/, '') || 'index.html';
  if (Object.hasOwn(FILES, path)) event.respondWith(answer(event, path));
});
