// The site's own line icons, drawn on a 24 by 24 grid. An icon is decoration:
// the words beside it, or the control's aria-label, say what it does.
const SVG = 'http://www.w3.org/2000/svg';

const PATHS = {
  back: 'm15 5-7 7 7 7',
  close: 'M6 6l12 12M18 6 6 18',
  down: 'M12 5v14M6 13l6 6 6-6',
  gear: 'M12 5.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M18.5 12.0L21.5 12.0M16.6 16.6L18.7 18.7M12.0 18.5L12.0 21.5M7.4 16.6L5.3 18.7M5.5 12.0L2.5 12.0M7.4 7.4L5.3 5.3M12.0 5.5L12.0 2.5M16.6 7.4L18.7 5.3',
  grip: 'M5 9h14M5 15h14',
  next: 'M6 5v14l10-7zM19 5v14',
  open: 'm6 9 6 6 6-6',
  pause: 'M9 5v14M15 5v14',
  play: 'M8 5v14l11-7z',
  plus: 'M12 5v14M5 12h14',
  previous: 'M18 5v14L8 12zM5 5v14',
  up: 'M12 19V5M6 11l6-6 6 6',
};

export function icon(name) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', PATHS[name]);
  svg.append(path);
  return svg;
}
