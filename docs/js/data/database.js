// Saved data in the browser's IndexedDB. Sites under the same github.io
// address share storage, so the name starts with workout-site-.
import { STORES } from '../core/data-format.js';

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
      return (await open()).transaction(STORES, mode, options);
    } catch (error) {
      if (error.name !== 'InvalidStateError') throw error;
      opening = null; // the connection was lost, so open a new one
      return (await open()).transaction(STORES, mode, options);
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
    async readAll() {
      const requests = await run('readonly', (transaction) =>
        STORES.map((store) => transaction.objectStore(store).getAll()));
      return Object.fromEntries(STORES.map((store, index) => [store, requests[index].result]));
    },

    // records is { storeName: [record, …] }. With replace, whatever was saved
    // before is removed in the same step.
    async save(records, { replace = false } = {}) {
      await run('readwrite', (transaction) => {
        if (replace) STORES.forEach((store) => transaction.objectStore(store).clear());
        for (const [store, list] of Object.entries(records)) {
          list.forEach((record) => transaction.objectStore(store).put(record));
        }
      });
    },
  };
}
