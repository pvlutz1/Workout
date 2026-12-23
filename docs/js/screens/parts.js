// Pieces that several screens use.
import { button, make } from '../dom.js';
import { icon } from '../icons.js';
import { goBack } from '../router.js';
import { exportBackup } from './export-backup.js';

// The router moves the focus here, so a screen reader starts at the title.
export const title = (text) => make('h1', { tabindex: '-1' }, text);

export const backButton = (text, fallback) =>
  button([icon('back'), text], () => goBack(fallback), 'back');

// One line of a list of records, or a dash when there is none yet.
export function recordRow({ label, detail, value, href }) {
  const parts = [
    make('span', {}, make('span', { class: 'row-name' }, label), make('span', { class: 'row-detail' }, detail)),
    make('span', { class: 'best-value' }, value ?? '–'),
  ];
  return href ? make('li', {}, make('a', { class: 'best', href }, parts)) : make('li', { class: 'best' }, parts);
}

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

// A delete button that asks first. `question` says what is lost.
export function deletePart(store, { noun, question, remove }) {
  const problem = make('div');
  const area = make('div');
  let busy = false; // a second tap would go back twice
  async function removeOnce() {
    if (busy) return;
    busy = true;
    await trySave(store, problem, remove);
    busy = false;
  }
  function offer() {
    area.replaceChildren(button(`Delete ${noun}`, () => {
      area.replaceChildren(make('div', { class: 'problem', role: 'group', 'aria-label': `Delete ${noun}` },
        make('p', {}, `${question} You can't undo this.`),
        button('Yes, delete it', removeOnce, 'button danger'),
        button('No, keep it', offer, 'button secondary')));
    }, 'button danger'));
  }
  offer();
  return make('div', {}, area, problem);
}
