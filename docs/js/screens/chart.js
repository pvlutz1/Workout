// Draws one chart as SVG, with the chosen point in words above it and every
// number in a table below it. It knows nothing about workouts.
import { axisTicks } from '../core/charts.js';
import { make } from '../dom.js';
import { icon } from '../icons.js';

const SVG = 'http://www.w3.org/2000/svg';
const WIDTH = 320;
const HEIGHT = 190;
const EDGE = { top: 12, right: 10, bottom: 26 };
const LETTER = 7; // about the width of a digit
const GAP = 2; // between the parts of a stacked bar, and between bars
const WIDEST_BAR = 24;
const MANY_POINTS = 40;

export const draw = (tag, attributes, ...children) => {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) if (value !== undefined) element.setAttribute(name, value);
  element.append(...children);
  return element;
};
const tenth = (number) => Math.round(number * 10) / 10;

// Round at the top, square where it stands on something.
function barPath(x, y, width, height, isTop) {
  const round = isTop ? Math.min(4, width / 2, height) : 0;
  return `M${tenth(x)} ${tenth(y + height)}V${tenth(y + round)}q0 ${-round} ${round} ${-round}h${tenth(width - 2 * round)}q${round} 0 ${round} ${round}V${tenth(y + height)}z`;
}

function bars(points, series, place, slot) {
  const width = Math.min(WIDEST_BAR, slot > 4 ? slot - Math.max(GAP, slot * 0.25) : slot);
  return points.flatMap(({ values }, index) => {
    const top = values.findLastIndex((value) => value > 0);
    let below = 0;
    return values.flatMap((value, at) => {
      if (value <= 0) return [];
      const from = place.y(below);
      below += value;
      const to = place.y(below);
      const lift = at > values.findIndex((each) => each > 0) && from - to > 2 * GAP ? GAP : 0;
      return [draw('path', { class: `mark ${series[at].color}`, d: barPath(place.x(index) - width / 2, to, width, from - to - lift, at === top) })];
    });
  });
}

function dots(points, series, place) {
  const at = points.map(({ values: [value] }, index) => [tenth(place.x(index)), tenth(place.y(value))]);
  const { color } = series[0];
  return [
    draw('polyline', { class: `chart-line ${color}`, points: at.join(' ') }),
    ...(points.length > MANY_POINTS ? [] : at.map(([cx, cy]) => draw('circle', { class: `mark dot ${color}`, cx, cy, r: 5 }))),
  ];
}

// Where each point stands: evenly for weeks, and by its time for the others.
function xPlaces(points, isBars, left, right) {
  const slot = (right - left) / points.length;
  const even = points.map((_, index) => left + slot * (index + 0.5));
  const times = points.map(({ time }) => time);
  const span = times.at(-1) - times[0];
  if (isBars || !(span > 0)) return { slot, xs: even };
  const inset = 8;
  return { slot, xs: times.map((time) => left + inset + ((time - times[0]) / span) * (right - left - 2 * inset)) };
}

function table(points, series, format) {
  const isSplit = series.length > 1;
  return make('details', { class: 'numbers' },
    make('summary', {}, 'Show the numbers', icon('open')),
    make('table', {},
      isSplit ? make('thead', {}, make('tr', {}, make('th', { scope: 'col' }, 'Week'), series.map(({ name }) => make('th', { scope: 'col' }, name)))) : null,
      make('tbody', {}, [...points].reverse().map(({ when, values, text }) => make('tr', {},
        make('th', { scope: 'row' }, when), values.map((value) => make('td', {}, text ?? format(value))))))));
}

// options:
//   label       what is drawn, for a screen reader
//   kind        'bars', one for each week, or 'dots', joined by a line
//   points      [{ when, axis, values, time, text }], oldest first. `when` and
//               `axis` are the date in full and in short, `time` the
//               milliseconds of a dot, and `text` replaces the formatted value
//   series      [{ name, color }], one for each of the values
//   format      turns a value into words
//   tick        the same for the axis, shorter
//   isLowBetter draws the lowest value at the top
//   axis        what axisTicks needs to know
export function chart({ label, kind, points, series, format, tick = format, isLowBetter = false, axis = {} }) {
  const isBars = kind === 'bars';
  const total = ({ values }) => values.reduce((sum, value) => sum + value, 0);
  const filled = points.filter((point) => !isBars || total(point) > 0);
  const value = make('p', { class: 'chart-value' });
  const when = make('p', { class: 'chart-when muted' });
  const legend = series.length > 1
    ? make('ul', { class: 'legend' }, series.map(({ name, color }) => make('li', {}, make('span', { class: `swatch ${color}` }), name))) : null;

  const words = (point) => ({
    value: point.text ?? format(total(point)),
    when: [point.when, series.length > 1
      ? series.flatMap(({ name }, index) => (point.values[index] > 0 ? [`${name.toLowerCase()} ${format(point.values[index])}`] : [])).join(', ')
      : ''].filter(Boolean).join(': '),
  });
  function showWords(point) {
    const said = words(point);
    value.textContent = said.value;
    when.textContent = said.when;
    return `${said.when}: ${said.value}`;
  }

  // One result makes no chart, so it is shown as a number.
  if (filled.length === 1) {
    showWords(filled[0]);
    return make('div', { class: 'chart' }, value, when, make('p', { class: 'muted' }, `The chart starts with the second ${isBars ? 'week' : 'result'}.`));
  }

  const totals = points.map(total);
  const ticks = axisTicks(Math.min(...totals), Math.max(...totals), { fromZero: isBars, ...axis });
  const tickTexts = ticks.map(tick);
  const left = Math.max(...tickTexts.map((text) => text.length)) * LETTER + 10;
  const [right, bottom] = [WIDTH - EDGE.right, HEIGHT - EDGE.bottom];
  const { slot, xs } = xPlaces(points, isBars, left, right);
  const share = (number) => (number - ticks[0]) / (ticks.at(-1) - ticks[0]);
  const place = {
    x: (index) => xs[index],
    y: (number) => (isLowBetter
      ? EDGE.top + share(number) * (bottom - EDGE.top)
      : bottom - share(number) * (bottom - EDGE.top)),
  };

  const cursor = draw('line', { class: 'chart-cursor', y1: EDGE.top - 6, y2: bottom });
  const chosenDot = isBars ? null : draw('circle', { class: `mark dot chosen ${series[0].color}`, r: 7 });
  const [firstX, lastX] = isBars ? [xs[0] - slot / 2, xs.at(-1) + slot / 2] : [xs[0], xs.at(-1)];
  const svg = draw('svg', {
    class: 'plot', viewBox: `0 0 ${WIDTH} ${HEIGHT}`, tabindex: 0, role: 'slider', 'aria-label': label,
    'aria-valuemin': 1, 'aria-valuemax': points.length,
  },
  ...ticks.map((number, index) => draw('g', {},
    draw('line', { class: 'chart-grid', x1: left, x2: right, y1: tenth(place.y(number)), y2: tenth(place.y(number)) }),
    draw('text', { x: left - 8, y: tenth(place.y(number) + 4), 'text-anchor': 'end' }, tickTexts[index]))),
  cursor,
  ...(isBars ? bars(points, series, place, slot) : dots(points, series, place)),
  ...(chosenDot ? [chosenDot] : []),
  draw('text', { x: tenth(Math.max(left, firstX)), y: HEIGHT - 6 }, points[0].axis),
  points.at(-1).axis === points[0].axis ? ''
    : draw('text', { x: tenth(Math.min(right, lastX)), y: HEIGHT - 6, 'text-anchor': 'end' }, points.at(-1).axis));

  let chosen = -1;
  function choose(index) {
    if (index === chosen) return;
    chosen = index;
    svg.setAttribute('aria-valuenow', index + 1);
    svg.setAttribute('aria-valuetext', showWords(points[index]));
    cursor.setAttribute('x1', tenth(xs[index]));
    cursor.setAttribute('x2', tenth(xs[index]));
    chosenDot?.setAttribute('cx', tenth(xs[index]));
    chosenDot?.setAttribute('cy', tenth(place.y(points[index].values[0])));
  }
  // The nearest one, so that a finger doesn't have to hit it.
  function chooseAt({ clientX }) {
    const box = svg.getBoundingClientRect();
    const x = ((clientX - box.left) / box.width) * WIDTH;
    choose(xs.reduce((best, each, index) => (Math.abs(each - x) < Math.abs(xs[best] - x) ? index : best), 0));
  }
  svg.addEventListener('pointerdown', chooseAt);
  svg.addEventListener('pointermove', chooseAt);
  svg.addEventListener('keydown', (event) => {
    const last = points.length - 1;
    const next = {
      ArrowLeft: chosen - 1, ArrowDown: chosen - 1, ArrowRight: chosen + 1, ArrowUp: chosen + 1, Home: 0, End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    choose(Math.min(last, Math.max(0, next)));
  });
  choose(points.indexOf(filled.at(-1)));

  return make('div', { class: 'chart' }, value, when, legend, svg, table(filled, series, format));
}
