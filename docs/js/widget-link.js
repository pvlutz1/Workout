// Sends the list of finished workouts to the owner's own Firebase project,
// where their widget reads it (SPEC.md section 9c). Every message holds the whole list, so one
// that gets lost is made good by the next.
import { widgetMessage, widgetRequest } from './core/widget.js';
import { dayOf } from './core/days.js';

// Another copy of the site may have written over it, so opening the site sends it again.
const AGAIN_AFTER_MS = 3 * 60 * 60 * 1000;
const GIVE_UP_AFTER_MS = 15000;
// Only notes when it was sent, so it isn't saved data and not in backups.
const SENT_KEY = 'workout-site-widget-sent';

export function createWidgetLink({
  store, storage,
  send = (...request) => fetch(...request),
  now = () => new Date(),
  timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone,
}) {
  let sent = null; // { code, changedAt, sentAt }
  try {
    sent = JSON.parse(storage.getItem(SENT_KEY));
  } catch {
    // Then it is sent once more than needed.
  }
  function noteSent(note) {
    sent = note;
    try {
      storage.setItem(SENT_KEY, JSON.stringify(note));
    } catch {
      // The same.
    }
  }

  // Plain text needs no permission request first, and keepalive lets it finish
  // while the site closes.
  async function put(code, message) {
    const { url, body } = widgetRequest(code, message);
    const answer = await send(url, {
      method: 'POST', body, keepalive: true, credentials: 'omit', signal: AbortSignal.timeout(GIVE_UP_AFTER_MS),
    });
    if (!answer.ok) throw new Error(`The widget message was refused: ${answer.status}`);
  }

  // Returns 'off', 'empty' (nothing was ever saved here), 'sent' or 'failed'.
  async function sendNow() {
    const { widgetCode: code, lastChangeAt } = await store.readSettings();
    if (!code) return 'off';
    if (!lastChangeAt) return 'empty';
    try {
      const today = dayOf({ startedAt: now().toISOString(), timeZone: timeZone() });
      const message = widgetMessage(await store.readFinished(), lastChangeAt, today);
      await put(code, message);
      noteSent({ code, changedAt: lastChangeAt, sentAt: now().toISOString() });
      return 'sent';
    } catch (error) {
      console.warn(error);
      return 'failed';
    }
  }

  return {
    sendNow,
    // Takes the message away again. Returns whether that worked.
    async remove(code) {
      try {
        await put(code, null);
        noteSent(null);
        return true;
      } catch (error) {
        console.warn(error);
        return false;
      }
    },
    // Sends if there is something new, or the last message is getting old.
    async sendIfDue() {
      const { widgetCode: code, lastChangeAt } = await store.readSettings();
      const isFresh = sent?.code === code && sent.changedAt === lastChangeAt
        && Math.abs(now() - Date.parse(sent.sentAt)) < AGAIN_AFTER_MS;
      return code && !isFresh ? sendNow() : 'off';
    },
    lastSentAt: (code) => (sent?.code === code ? sent.sentAt : null),
  };
}
