// Gets a workout from the Claude app by copy and paste (SPEC.md section 3.9).
import { AnswerError, makeRequest, readAnswer, similarExercises } from '../core/ask-claude.js';
import { findExercises } from '../core/library.js';
import { button, make } from '../dom.js';
import { icon } from '../icons.js';
import { go, goInstead } from '../router.js';
import { backButton, title } from './parts.js';
import { arrival } from './workout-edit.js';

const PROBLEMS = {
  none: () => "There is no workout in this text. Copy Claude's whole answer and paste it again.",
  request: () => "This is the request, not Claude's answer. Copy the answer in the Claude app and paste it here.",
  unusable: (where) => `The site can't use one part of this workout: ${where}. Tell Claude about it, then copy the new answer and paste it here.`,
};

const nothingPasted = () => ({ text: '', choices: new Map(), isChoosing: false });
// Kept while the site is open, so adding a movement to the library, or
// finishing another workout first, doesn't lose the answer.
let pasted = nothingPasted();

export const askClaudeScreen = (store, drafts) => async () => {
  const exercises = await store.readExercises();
  const inUse = findExercises(exercises, {});

  // Copying the request

  const copyMessage = make('p', { role: 'status' });
  const request = make('textarea', { id: 'request', rows: '10', readonly: true, 'aria-label': 'The request' });
  request.value = makeRequest(exercises);
  const requestDetails = make('details', {}, make('summary', {}, 'See what is copied', icon('open')), request);

  async function copyRequest() {
    copyMessage.textContent = '';
    try {
      await navigator.clipboard.writeText(request.value);
      copyMessage.textContent = 'Copied. Now go to the Claude app.';
    } catch (error) {
      console.warn(error);
      requestDetails.open = true;
      request.focus();
      request.select();
      copyMessage.textContent = "The copy didn't work. Press and hold the text below, tap Select All, then Copy.";
    }
  }

  // Reading the answer

  const problem = make('p', { id: 'answer-problem', class: 'field-problem', role: 'alert' });
  const panel = make('div');
  const answer = make('textarea', {
    id: 'answer', rows: '6', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', 'aria-describedby': problem.id,
    oninput: () => changeText(),
  });
  const useText = button('Use this text', () => readText(), 'button secondary');

  function changeText() {
    pasted = { ...nothingPasted(), text: answer.value };
    problem.textContent = '';
    panel.replaceChildren();
    useText.hidden = answer.value.trim() === '';
  }

  async function paste() {
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch (error) {
      console.warn(error); // refused, or the iPhone's Paste button wasn't tapped
    }
    if (text.trim() === '') {
      problem.textContent = 'Nothing was pasted. Press and hold in the box below, tap Paste, then tap Use this text.';
      return;
    }
    answer.value = text;
    changeText();
    readText();
  }

  function readText() {
    problem.textContent = '';
    panel.replaceChildren();
    try {
      const { workout, missing } = readAnswer(pasted.text, exercises, pasted.choices);
      if (workout) offerWorkout(workout);
      else chooseMovements(missing);
    } catch (error) {
      if (!(error instanceof AnswerError)) throw error;
      problem.textContent = PROBLEMS[error.code](error.where);
      problem.scrollIntoView({ block: 'center' });
    }
  }

  function showPanel(name, ...content) {
    const shown = make('div', { class: 'panel', role: 'group', 'aria-label': name, tabindex: '-1' }, content);
    panel.replaceChildren(shown);
    shown.focus({ preventScroll: true });
    shown.scrollIntoView({ block: 'nearest' });
  }

  function offerWorkout(workout) {
    const unfinished = drafts.read(null);
    if (!unfinished) {
      openWorkout(workout);
      return;
    }
    const name = unfinished.name.trim();
    showPanel('Unfinished workout',
      make('p', {}, `You have a new workout that isn't saved yet${name ? `, “${name}”` : ''}. Only one can be open at a time.`),
      button('Keep it and go there', () => go('workouts/new')),
      button("Replace it with Claude's", () => openWorkout(workout), 'button danger'));
  }

  function openWorkout(workout) {
    drafts.keep(null, workout);
    pasted = nothingPasted();
    arrival.fromClaude = true;
    goInstead('workouts/new');
  }

  // Movements that aren't in the library

  function movementChoice(name) {
    const option = ({ id, name: text }) => make('option', { value: id, selected: pasted.choices.get(name) === id }, text);
    const similar = similarExercises(name, exercises);
    const others = inUse.filter((exercise) => !similar.includes(exercise));
    const select = make('select', {
      'aria-label': `Use instead of ${name}`,
      onchange: () => pasted.choices.set(name, select.value),
    },
    make('option', { value: '', disabled: true, selected: !pasted.choices.has(name) }, 'Use another movement'),
    similar.length > 0 ? make('optgroup', { label: 'Similar' }, similar.map(option)) : null,
    make('optgroup', { label: similar.length > 0 ? 'All others' : 'All' }, others.map(option)));
    return make('li', { class: 'missing' },
      make('span', { class: 'row-name' }, name),
      select,
      make('a', {
        class: 'link', href: `#library/new?name=${encodeURIComponent(name)}&then=back`, 'aria-label': `Add ${name} to the library`,
      }, 'Or add it to the library'));
  }

  function chooseMovements(missing) {
    pasted.isChoosing = true;
    const choiceProblem = make('p', { class: 'field-problem', role: 'alert' });
    const count = missing.length === 1 ? '1 movement is' : `${missing.length} movements are`;
    showPanel('Movements to choose',
      make('h3', {}, `${count} not in your library`),
      make('ul', { class: 'rows' }, missing.map(movementChoice)),
      choiceProblem,
      button('Open the workout', () => {
        if (missing.every((name) => pasted.choices.has(name))) readText();
        else choiceProblem.textContent = 'Choose a movement for each name first.';
      }));
  }

  // Coming back from adding a movement shows what is left to choose. When
  // nothing is, the owner still decides when to open the workout.
  function resumeChoosing() {
    try {
      const { missing } = readAnswer(pasted.text, exercises);
      if (missing.length > 0) chooseMovements(missing);
      else showPanel('Movements to choose', make('p', {}, 'Every movement is in your library now.'), button('Open the workout', readText));
    } catch (error) {
      console.warn(error);
    }
  }

  answer.value = pasted.text;
  useText.hidden = pasted.text.trim() === '';
  const isResuming = pasted.isChoosing;
  if (isResuming) resumeChoosing();

  return {
    keepScroll: isResuming,
    content: make('div', {},
      backButton('Workouts', 'workouts'),
      title('Ask Claude for a workout'),
      make('p', { class: 'muted' }, 'Free, by copy and paste. This site sends nothing itself.'),
      make('section', {},
        make('h2', {}, '1. Copy the request'),
        make('p', {}, `It holds your equipment, your usual kind of workout, the ${inUse.length} movements in your library with their levels, and the form the answer must have.`),
        button('Copy request', copyRequest),
        copyMessage,
        requestDetails),
      make('section', {},
        make('h2', {}, '2. Ask in the Claude app'),
        make('p', {}, 'Start a new chat and paste the request. After it, type what you want, such as “25 minutes, mostly pulling”, and send it.'),
        make('p', {}, "Then tap the copy button under Claude's answer.")),
      make('section', {},
        make('h2', {}, '3. Paste the answer'),
        make('p', {}, 'If the iPhone shows a small Paste button, tap that too. The workout opens for you to check before anything is saved.'),
        button('Paste workout', paste),
        problem,
        make('label', { class: 'field', for: 'answer' }, "Claude's answer"),
        answer,
        useText,
        panel)),
  };
};
