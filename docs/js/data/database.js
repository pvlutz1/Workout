// Saved data in the browser's IndexedDB. Sites under the same github.io
// address share storage, so the name starts with workout-site-.
import { ACTIVE_STORE, ROUTE_STORE, SETTINGS_ID, START_SOUND, STORES } from '../core/data-format.js';

const ALL_STORES = [...STORES, ACTIVE_STORE];
const DATABASE_NAME = 'workout-site-data';

// One step per schema version: UPGRADES[0] makes version 1, and so on. Never
// change a step that has been published. Add a new one. The version comes from
// this list and not from another file, because a phone can hold an old copy of
// one file and a new copy of another for a few minutes after a release.
const UPGRADES = [
  (database) => {
    database.createObjectStore('exercises', { keyPath: 'id' });
    database.createObjectStore('settings', { keyPath: 'id' });
  },
  (database) => {
    database.createObjectStore('workouts', { keyPath: 'id' });
  },
  (database, transaction) => {
    database.createObjectStore('sessions', { keyPath: 'id' });
    database.createObjectStore('active', { keyPath: 'id' });
    const settings = transaction.objectStore('settings');
    const reading = settings.get(SETTINGS_ID);
    reading.onsuccess = () => {
      if (reading.result) settings.put({ sound: START_SOUND, ...reading.result });
    };
  },
  (database, transaction) => {
    database.createObjectStore('rows', { keyPath: 'id' });
    const settings = transaction.objectStore('settings');
    const reading = settings.get(SETTINGS_ID);
    reading.onsuccess = () => {
      // From version 1 or 2, this reads before the step above has written, so
      // it must add the sound as well.
      if (reading.result) settings.put({ sound: START_SOUND, rowUnit: null, ...reading.result });
    };
  },
  (database) => {
    database.createObjectStore('runs', { keyPath: 'id' });
    database.createObjectStore('routes', { keyPath: 'id' });
  },
  // 'always' was the start setting before it turned out to stop music. Reads
  // before the steps above have written, so it adds what they add.
  (database, transaction) => {
    const settings = transaction.objectStore('settings');
    const reading = settings.get(SETTINGS_ID);
    reading.onsuccess = () => {
      if (!reading.result) return;
      const { sound, ...others } = reading.result;
      settings.put({ rowUnit: null, ...others, sound: { ...START_SOUND, ...sound, mode: START_SOUND.mode } });
    };
  },
  // The first reading comes before the steps above have written, and the second
  // one after, so this keeps whatever they changed.
  (database, transaction) => {
    const settings = transaction.objectStore('settings');
    settings.get(SETTINGS_ID).onsuccess = () => {
      const reading = settings.get(SETTINGS_ID);
      reading.onsuccess = () => {
        if (reading.result) settings.put({ widgetCode: null, ...reading.result });
      };
    };
  },
  // Codes of version 1.2.0 were for a service that turned out to refuse
  // websites. Coming from an older version there is no code yet, and the step
  // above adds the field.
  (database, transaction) => {
    const settings = transaction.objectStore('settings');
    const reading = settings.get(SETTINGS_ID);
    reading.onsuccess = () => {
      if (reading.result?.widgetCode) settings.put({ ...reading.result, widgetCode: null });
    };
  },
];
export const DATABASE_VERSION = UPGRADES.length;

export function createDatabase(indexedDB = globalThis.indexedDB) {
  let opening = null;

  function open() {
    opening ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      request.onupgradeneeded = ({ oldVersion }) => {
        UPGRADES.slice(oldVersion).forEach((upgrade) => upgrade(request.result, request.transaction));
      };
      request.onsuccess = () => {
        const database = request.result;
        // iOS can drop the connection while the site is in the background, and
        // a newer version of the site in another tab needs it closed.
        database.onclose = () => { opening = null; };
        database.onversionchange = () => {
          database.close();
          opening = null;
        };
        resolve(database);
      };
      request.onerror = () => reject(request.error);
    }).catch((error) => {
      opening = null;
      throw error;
    });
    return opening;
  }

  async function beginTransaction(mode, options) {
    try {
      return (await open()).transaction(ALL_STORES, mode, options);
    } catch (error) {
      if (error.name !== 'InvalidStateError') throw error;
      opening = null; // the connection was lost, so open a new one
      return (await open()).transaction(ALL_STORES, mode, options);
    }
  }

  // Either everything in the transaction happens or nothing does.
  async function run(mode, work) {
    const transaction = await beginTransaction(mode, { durability: 'strict' });
    return new Promise((resolve, reject) => {
      transaction.onabort = () => reject(transaction.error);
      let result;
      transaction.oncomplete = () => resolve(result);
      try {
        result = work(transaction);
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    });
  }

  return {
    // Every store by name. Routes are left out unless they are asked for.
    async readAll({ withRoutes = false } = {}) {
      const stores = ALL_STORES.filter((store) => withRoutes || store !== ROUTE_STORE);
      const requests = await run('readonly', (transaction) =>
        stores.map((store) => transaction.objectStore(store).getAll()));
      return Object.fromEntries(stores.map((store, index) => [store, requests[index].result]));
    },

    async readRoute(id) {
      const request = await run('readonly', (transaction) => transaction.objectStore(ROUTE_STORE).get(id));
      return request.result ?? null;
    },

    // records is { storeName: [record, …] }. With replace, whatever was saved
    // before is removed in the same step, except an unfinished workout. remove
    // is { storeName: [id, …] }.
    async save(records, { replace = false, remove = {} } = {}) {
      await run('readwrite', (transaction) => {
        if (replace) STORES.forEach((store) => transaction.objectStore(store).clear());
        for (const [store, ids] of Object.entries(remove)) {
          ids.forEach((id) => transaction.objectStore(store).delete(id));
        }
        for (const [store, list] of Object.entries(records)) {
          list.forEach((record) => transaction.objectStore(store).put(record));
        }
      });
    },
  };
}
