// Sends the list of finished workouts to ntfy.sh, where the owner's widget
// reads it (SPEC.md section 9c). Every message holds the whole list, so one
// that gets lost is made good by the next.
import { widgetMessage } from './core/widget.js';
import { dayOf } from './core/days.js';

const ADDRESS = 'https://ntfy.sh/';
// ntfy.sh forgets a message after 12 hours, so opening the site sends it again.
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

  // Returns 'off', 'empty' (nothing was ever saved here), 'sent' or 'failed'.
  async function sendNow() {
    const { widgetCode: code, lastChangeAt } = await store.readSettings();
    if (!code) return 'off';
    if (!lastChangeAt) return 'empty';
    try {
      const today = dayOf({ startedAt: now().toISOString(), timeZone: timeZone() });
      const message = widgetMessage(await store.readFinished(), lastChangeAt, today);
      // Plain text needs no permission request first. firebase=no keeps ntfy.sh
      // from passing it on, and keepalive lets it finish while the site closes.
      const answer = await send(`${ADDRESS}${code}?firebase=no`, {
        method: 'POST', body: JSON.stringify(message), keepalive: true, credentials: 'omit',
        signal: AbortSignal.timeout(GIVE_UP_AFTER_MS),
      });
      if (!answer.ok) return 'failed';
      noteSent({ code, changedAt: lastChangeAt, sentAt: now().toISOString() });
      return 'sent';
    } catch (error) {
      console.warn(error);
      return 'failed';
    }
  }

  return {
    sendNow,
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
