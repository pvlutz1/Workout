// Pieces that several screens use.
import { button, make } from '../dom.js';
import { icon } from '../icons.js';
import { goBack } from '../router.js';
import { exportBackup } from './export-backup.js';

// The router moves the focus here, so a screen reader starts at the title.
export const title = (text) => make('h1', { tabindex: '-1' }, text);

export const backButton = (text, fallback) =>
  button([icon('back'), text], () => goBack(fallback), 'back');

// Tries to save. If that fails, shows why in `place` and offers to try again.
// Returns true when it was saved.
export async function trySave(store, place, save) {
  place.replaceChildren();
  try {
    await save();
    return true;
  } catch (error) {
    console.error(error);
    const message = make('p', { role: 'status' });
    place.replaceChildren(make('div', { class: 'problem', role: 'alert' },
      make('p', {}, "This wasn't saved."),
      button('Try again', () => trySave(store, place, save)),
      button('Export backup', async () => { message.textContent = (await exportBackup(store)).message; }, 'button secondary'),
      message));
    place.scrollIntoView({ block: 'center' });
    return false;
  }
}

// Says what was just removed, with a button that puts it back.
export function undoNotice(store, place, text, undo) {
  place.replaceChildren(make('p', { class: 'banner floating', role: 'status' },
    `${text} `,
    button('Undo', () => trySave(store, place, undo), 'link')));
}
