import { createDatabase } from './data/database.js';
import { createDrafts } from './data/drafts.js';
import { createStore } from './data/store.js';
import { make } from './dom.js';
import { createWidgetLink } from './widget-link.js';
import { createLiveSession } from './live-session.js';
import { goBack, startRouter } from './router.js';
import { askClaudeScreen } from './screens/ask-claude.js';
import { builderScreen } from './screens/builder.js';
import { exerciseFormScreen } from './screens/exercise-form.js';
import { exerciseScreen } from './screens/exercise.js';
import { chartsScreen } from './screens/charts.js';
import { correctRowScreen, correctSessionScreen } from './screens/correct.js';
import { finishScreen } from './screens/finish.js';
import { historyScreen, recordsScreen } from './screens/history.js';
import { libraryScreen } from './screens/library.js';
import { movementPickerScreen } from './screens/movement-picker.js';
import { title } from './screens/parts.js';
import { playerScreen } from './screens/player.js';
import { setUpRunTest } from './screens/run-test.js';
import { rowDoneScreen } from './screens/row-done.js';
import { rowScreen, rowStartScreen } from './screens/rows.js';
import { correctRunScreen, newRunScreen } from './screens/run-form.js';
import { runImportScreen } from './screens/run-import.js';
import { runScreen, runsScreen } from './screens/runs.js';
import { sessionScreen } from './screens/sessions.js';
import { settingsScreen } from './screens/settings.js';
import { setUpTimerTest } from './screens/timer-test.js';
import { todayScreen } from './screens/today.js';
import { setUpVoiceTest } from './screens/voice-test.js';
import { workoutsScreen } from './screens/workouts.js';

const store = createStore({ database: createDatabase(), onChange: () => tellWidget() });
// Reading localStorage itself can fail, so it is only touched when used.
const storage = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  removeItem: (key) => localStorage.removeItem(key),
};
const drafts = createDrafts(storage);
const widget = createWidgetLink({ store, storage });
const live = createLiveSession({ store });
const page = document.getElementById('page');
const testsPage = document.getElementById('tests-page');

// The milestone 2 tests are written out in index.html, not built by script.
setUpRunTest();
const timerTest = setUpTimerTest();
const voiceTest = setUpVoiceTest();
document.getElementById('tests-back').addEventListener('click', () => goBack('settings'));

function testsScreen() {
  page.hidden = true;
  testsPage.hidden = false;
  testsPage.querySelector('h1').focus();
  return {
    tabs: false,
    content: '',
    onLeave() {
      timerTest.stopEarly();
      voiceTest.stopEarly();
      testsPage.hidden = true;
      page.hidden = false;
    },
  };
}

function problemScreen(error) {
  console.error(error);
  return {
    content: make('div', {},
      title("Your saved data couldn't be opened"),
      make('p', {}, 'Nothing was deleted. Close the site completely, then open it again. If it keeps happening, restart the phone.')),
  };
}

// The starting library goes in before the first screen reads anything. If that
// fails, the next screen tries again.
let started = null;
const afterStart = (screen) => async (address) => {
  started ??= store.start().catch((error) => {
    started = null;
    throw error;
  });
  await started;
  live.useSettings(await store.readSettings());
  await live.open();
  return screen(address);
};

startRouter({
  page,
  tabBar: document.getElementById('tabs'),
  onError: problemScreen,
  // An update is never offered during a workout or a row, or while typing one in.
  onShow: ({ tabs }) => document.body.classList.toggle('busy', !tabs || live.current() !== null),
  routes: [
    [/^today$/, afterStart(todayScreen(store, drafts, live))],
    [/^workouts$/, afterStart(workoutsScreen(store, drafts, live))],
    [/^workouts\/ask-claude$/, afterStart(askClaudeScreen(store, drafts))],
    [/^workouts\/([^/]+)\/add$/, afterStart(movementPickerScreen(store, drafts))],
    [/^workouts\/([^/]+)$/, afterStart(builderScreen(store, drafts, live))],
    [/^play$/, afterStart(playerScreen(store, live))],
    [/^finish$/, afterStart(finishScreen(store, drafts, live))],
    [/^row$/, afterStart(rowStartScreen(store, live))],
    [/^row\/done$/, afterStart(rowDoneScreen(store, live))],
    [/^row\/([^/]+)\/correct$/, afterStart(correctRowScreen(store))],
    [/^row\/([^/]+)$/, afterStart(rowScreen(store))],
    [/^runs$/, afterStart(runsScreen(store))],
    [/^runs\/import$/, afterStart(runImportScreen(store))],
    [/^runs\/new$/, afterStart(newRunScreen(store))],
    [/^runs\/([^/]+)\/correct$/, afterStart(correctRunScreen(store))],
    [/^runs\/([^/]+)$/, afterStart(runScreen(store))],
    [/^history$/, afterStart(historyScreen(store))],
    [/^history\/records$/, afterStart(recordsScreen(store))],
    [/^history\/charts$/, afterStart(chartsScreen(store))],
    [/^history\/([^/]+)\/correct$/, afterStart(correctSessionScreen(store))],
    [/^history\/([^/]+)$/, afterStart(sessionScreen(store))],
    [/^library$/, afterStart(libraryScreen(store))],
    [/^library\/new$/, afterStart(exerciseFormScreen(store))],
    [/^library\/([^/]+)\/edit$/, afterStart(exerciseFormScreen(store))],
    [/^library\/([^/]+)$/, afterStart(exerciseScreen(store))],
    [/^settings$/, afterStart(settingsScreen(store, live, widget))],
    [/^settings\/tests$/, testsScreen],
  ],
});

// Tells the owner's widget what was done, if they connected one: after each
// change, and when the site is opened, shown again or back online. It never
// holds anything up, and a failure is made good the next time.
function tellWidget() {
  widget.sendIfDue().catch((error) => console.warn(error));
}
tellWidget();
window.addEventListener('online', tellWidget);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') tellWidget();
});

// iPhones show the pressed look of a button only when the page listens for touches.
document.addEventListener('touchstart', () => {}, { passive: true });

// Asks the browser not to clear the data by itself. Settings shows the answer.
navigator.storage?.persist?.().catch(() => {});
