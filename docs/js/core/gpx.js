// Reads GPX text into segments of raw track points. Works without a browser,
// so the same code is tested in Node and runs on the phone.

export class RunFileError extends Error {
  constructor(code) {
    super(code);
    this.code = code; // 'not-gpx', 'damaged', 'no-times' or 'too-little'
  }
}

const GPX_ROOT = /<(?:[\w.-]+:)?gpx[\s>]/;
const TOKEN = new RegExp(
  [
    '<!--[^]*?-->',
    '<!\\[CDATA\\[(?<cdata>[^]*?)\\]\\]>',
    '<\\?[^]*?\\?>',
    '<![^>]*>',
    '</(?<close>[^\\s<>/]+)\\s*>',
    '<(?<open>[^\\s<>/!?=]+)(?<attributes>(?:\\s+[^\\s=<>/]+\\s*=\\s*(?:"[^"]*"|\'[^\']*\'))*)\\s*(?<empty>/?)>',
  ].join('|'),
  'g',
);
export const ATTRIBUTE = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const ISO_TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:?\d\d)?$/i;

export const withoutPrefix = (name) => name.slice(name.indexOf(':') + 1);

export function looksLikeGpx(startOfFile) {
  return GPX_ROOT.test(startOfFile);
}

export function readNumber(text) {
  const trimmed = (text ?? '').trim();
  const value = Number(trimmed);
  return trimmed !== '' && Number.isFinite(value) ? value : null;
}

// Milliseconds since 1970, UTC. GPX times are UTC even if the zone is missing.
export function readTime(text) {
  const trimmed = text.trim();
  const match = ISO_TIME.exec(trimmed);
  if (!match) return null;
  const time = Date.parse(match[1] ? trimmed : `${trimmed}Z`);
  return Number.isNaN(time) ? null : time;
}

function readPosition(attributes) {
  const values = {};
  for (const [, name, double, single] of attributes.matchAll(ATTRIBUTE)) values[name] = double ?? single;
  return { lat: readNumber(values.lat), lon: readNumber(values.lon), time: null, ele: null };
}

// Calls back for each opening tag, closing tag and piece of text, and throws
// 'damaged' unless every tag is complete and closed in order.
export function scan(xml, { onOpen, onClose, onText }) {
  const open = [];
  let position = 0;
  const text = (end) => {
    const between = xml.slice(position, end);
    if (between.includes('<')) throw new RunFileError('damaged');
    onText(between);
  };
  for (const match of xml.matchAll(TOKEN)) {
    text(match.index);
    position = match.index + match[0].length;
    const { cdata, close, open: opened, attributes, empty } = match.groups;
    if (cdata !== undefined) onText(cdata);
    if (opened) {
      onOpen(withoutPrefix(opened), attributes, open.length);
      if (empty) onClose(withoutPrefix(opened));
      else open.push(opened);
    }
    if (close) {
      if (open.pop() !== close) throw new RunFileError('damaged');
      onClose(withoutPrefix(close));
    }
  }
  text(xml.length);
  if (open.length > 0) throw new RunFileError('damaged');
}

// Returns [[{ lat, lon, time, ele }]], one list per track segment. Values that
// are missing or unreadable are null.
export function parseGpx(xml) {
  if (!looksLikeGpx(xml)) throw new RunFileError('not-gpx');
  const segments = [];
  let routePoints = 0;
  let point = null;
  let field = null; // the direct child of the current point being read
  let depthInPoint = 0;
  let content = '';

  scan(xml, {
    onOpen(name, attributes, depth) {
      if (depth === 0 && name !== 'gpx') throw new RunFileError('not-gpx');
      if (point) {
        depthInPoint += 1;
        if (depthInPoint === 1) {
          field = name;
          content = '';
        }
      } else if (name === 'trkseg') {
        segments.push([]);
      } else if (name === 'trkpt' && segments.length > 0) {
        point = readPosition(attributes);
        depthInPoint = 0;
      } else if (name === 'rtept') {
        routePoints += 1;
      }
    },
    onText(text) {
      if (point && depthInPoint === 1) content += text;
    },
    onClose() {
      if (!point) return;
      if (depthInPoint === 0) {
        segments.at(-1).push(point);
        point = null;
        return;
      }
      if (depthInPoint === 1) {
        if (field === 'time') point.time = readTime(content);
        if (field === 'ele') point.ele = readNumber(content);
      }
      depthInPoint -= 1;
    },
  });

  const points = segments.flat();
  const hasRoute = points.length > 0 || routePoints > 0;
  if (hasRoute && points.every(({ time }) => time === null)) throw new RunFileError('no-times');
  return segments;
}

const UNIT_METERS = { mi: 1609.344, km: 1000, m: 1 };

function readDuration(text) {
  const match = /\bDuration (?=\d)(?:(\d+)h ?)?(?:(\d+)m ?)?(?:(\d+)s)?/.exec(text);
  if (!match) return null;
  const [, hours = 0, minutes = 0, seconds = 0] = match;
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}

// WorkoutGPX writes Apple's own totals in the file's description, such as
// "Distance 1.47 mi, Duration 19m 38s". Either is null if it isn't there.
export function readSummary(xml) {
  const path = [];
  let description = '';
  scan(xml, {
    onOpen: (name) => path.push(name),
    onText(text) {
      if (path.at(-1) === 'desc' && ['metadata', 'trk'].includes(path.at(-2))) description += text;
    },
    onClose(name) {
      if (name === 'desc') description += '\n';
      path.pop();
    },
  });
  const distance = /\bDistance (\d+(?:\.\d+)?) ?(mi|km|m)\b/.exec(description);
  return {
    distanceMeters: distance ? Number(distance[1]) * UNIT_METERS[distance[2]] : null,
    runSec: readDuration(description),
  };
}
