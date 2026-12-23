import { openModeMessage } from './core/open-mode.js';
import { VERSION } from './version.js';

const isStandalone =
  window.matchMedia('(display-mode: standalone)').matches ||
  window.navigator.standalone === true;

document.getElementById('version').textContent = VERSION;
document.getElementById('open-mode').textContent = openModeMessage(isStandalone);
