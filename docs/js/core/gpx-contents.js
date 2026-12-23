// Lists what a GPX file holds besides positions, to find out what an exporter
// writes. Positions are never included, so the list is safe to share.
import { ATTRIBUTE, readNumber, readTime, scan, withoutPrefix } from './gpx.js';

const POSITION = /lat|lon|lng|coord/i;
const POINT = 'trkpt';

export function listContents(xml) {
  const fields = new Map();
  const path = [];
  const texts = [];
  const timed = []; // { time, speed } of each point
  let point = null;

  const note = (name, ownName, value) => {
    if (value === '') return;
    const shown = POSITION.test(ownName) ? 'hidden' : value;
    const field = fields.get(name);
    if (!field) fields.set(name, { name, count: 1, first: shown, last: shown });
    else Object.assign(field, { count: field.count + 1, last: shown });
  };

  // Short names: the parts from the point down, or everything under <gpx>.
  const nameHere = () => {
    const start = path.lastIndexOf(POINT);
    return (start >= 0 ? path.slice(start) : path.slice(path.length > 1 ? 1 : 0)).join(' > ');
  };

  scan(xml, {
    onOpen(name, attributes) {
      path.push(name);
      texts.push('');
      if (name === POINT) point = { time: null, speed: null };
      for (const [, key, double, single] of attributes.matchAll(ATTRIBUTE)) {
        if (/^(xmlns|xsi)(:|$)/.test(key)) continue;
        const own = withoutPrefix(key);
        note(`${nameHere()} ${own}`, own, double ?? single);
      }
    },
    onText(text) {
      if (texts.length > 0) texts[texts.length - 1] += text;
    },
    onClose(name) {
      const value = texts.pop().trim();
      note(nameHere(), name, value);
      path.pop();
      if (name === POINT) {
        if (point.time !== null) timed.push(point);
        point = null;
      } else if (point && name === 'time' && path.at(-1) === POINT) {
        point.time = readTime(value);
      } else if (point && name === 'speed') {
        point.speed = readNumber(value);
      }
    },
  });

  let speedMeters = null;
  for (let i = 1; i < timed.length; i += 1) {
    const seconds = (timed[i].time - timed[i - 1].time) / 1000;
    if (timed[i].speed === null || timed[i].speed < 0 || seconds <= 0) continue;
    speedMeters = (speedMeters ?? 0) + timed[i].speed * seconds;
  }
  return { fields: [...fields.values()], speedMeters };
}
