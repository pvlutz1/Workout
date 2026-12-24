// Finds out if the phone's voice is heard over music in silent mode, where beeps
// can't be. Safari plays the voice apart from its other sound. Only an iPhone can
// answer it.
import { button, make } from '../dom.js';

const TOTAL_SEC = 30;
const EVERY_SEC = 5;

export function setUpVoiceTest() {
  const status = make('p', { role: 'status' });
  let timer = null;
  let said = 0;
  let problem = '';

  function say(words) {
    const speech = new SpeechSynthesisUtterance(words);
    speech.lang = 'en-US';
    speech.onstart = () => { said += 1; };
    speech.onerror = ({ error }) => { problem = ` The phone says: ${error}.`; };
    speechSynthesis.speak(speech);
  }

  function stop() {
    if (timer === null) return;
    clearInterval(timer);
    timer = null;
    speechSynthesis.cancel();
    status.textContent = `Done. The voice spoke ${said} times.${problem}`;
  }

  function start() {
    stop();
    said = 0;
    problem = '';
    const startedAt = Date.now();
    let nextSec = EVERY_SEC;
    status.textContent = 'Listen for a voice every 5 seconds';
    say('Start');
    timer = setInterval(() => {
      const sec = (Date.now() - startedAt) / 1000;
      if (sec >= TOTAL_SEC) stop();
      else if (sec >= nextSec) {
        nextSec = (Math.floor(sec / EVERY_SEC) + 1) * EVERY_SEC;
        say('Rest');
      }
    }, 250);
  }

  document.getElementById('voice-test').append(button('Start voice test', start), button('Stop voice', stop, 'button secondary'), status);
  return { stopEarly: stop };
}
