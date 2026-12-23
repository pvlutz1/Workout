// Turns raw GPX points into a run's time and distance. Rules: SPEC.md section 8.
import { RunFileError } from './gpx.js';

const EARTH_RADIUS_M = 6371008.8;
export const MAX_SPEED = 10; // m/s; anything faster is a GPS jump
const PAUSE_MIN_SEC = 10;
const PAUSE_MAX_SPEED = 0.5; // m/s
const MIN_DISTANCE_M = 50;
const MAX_SUMMARY_DIFFERENCE = 0.2; // of the GPS distance
const MAX_EXTRA_SEC = 60; // the watch can start before its first GPS point

const radians = (degrees) => (degrees * Math.PI) / 180;

export function metersBetween(a, b) {
  const halfLat = Math.sin(radians(b.lat - a.lat) / 2);
  const halfLon = Math.sin(radians(b.lon - a.lon) / 2);
  const h = halfLat ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * halfLon ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

const secondsBetween = (a, b) => (b.time - a.time) / 1000;
const isJump = (a, b) => metersBetween(a, b) > MAX_SPEED * secondsBetween(a, b);

const isComplete = ({ lat, lon, time }) =>
  time !== null && lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

// The first point has nothing before it to be checked against. If the second
// and third agree with each other but not with it, the first is the bad one.
function firstPointIsWrong([first, second, third]) {
  return third !== undefined && isJump(first, second) && isJump(first, third) && !isJump(second, third);
}

function goodPoints(segment, lastTime, droppedBecause) {
  const complete = segment.filter(isComplete);
  droppedBecause.incomplete += segment.length - complete.length;
  while (firstPointIsWrong(complete)) {
    complete.shift();
    droppedBecause.jump += 1;
  }
  const good = [];
  for (const point of complete) {
    const previous = good.at(-1);
    if (point.time <= (previous?.time ?? lastTime)) droppedBecause.outOfOrder += 1;
    else if (previous && isJump(previous, point)) droppedBecause.jump += 1;
    else good.push(point);
  }
  return good;
}

export function measureRun(rawSegments) {
  const segments = [];
  const droppedBecause = { incomplete: 0, outOfOrder: 0, jump: 0 };
  let lastTime = -Infinity;
  for (const raw of rawSegments) {
    const good = goodPoints(raw, lastTime, droppedBecause);
    if (good.length === 0) continue;
    segments.push(good);
    lastTime = good.at(-1).time;
  }

  let distanceMeters = 0;
  let pausedSec = 0;
  let pauses = 0;
  const pause = (seconds) => {
    pausedSec += seconds;
    pauses += 1;
  };
  segments.forEach((points, index) => {
    if (index > 0) pause(secondsBetween(segments[index - 1].at(-1), points[0]));
    for (let i = 1; i < points.length; i += 1) {
      const meters = metersBetween(points[i - 1], points[i]);
      const seconds = secondsBetween(points[i - 1], points[i]);
      distanceMeters += meters;
      if (seconds > PAUSE_MIN_SEC && meters / seconds < PAUSE_MAX_SPEED) pause(seconds);
    }
  });

  const points = segments.flat();
  if (points.length < 2 || distanceMeters < MIN_DISTANCE_M) throw new RunFileError('too-little');
  const elapsedSec = secondsBetween(points[0], points.at(-1));
  if (elapsedSec <= pausedSec) throw new RunFileError('too-little');
  return {
    startedAt: new Date(points[0].time).toISOString(),
    distanceMeters,
    elapsedSec,
    runSec: elapsedSec - pausedSec,
    pauses,
    goodPoints: points.length,
    droppedPoints: rawSegments.flat().length - points.length,
    droppedBecause,
    segments,
  };
}

// Prefers Apple's totals from the file to the ones worked out from GPS, so the
// site matches the Fitness app. Totals that can't belong to this route are ignored.
export function withSummary(run, summary) {
  const gps = { distanceMeters: run.distanceMeters, runSec: run.runSec };
  const distanceFits =
    summary.distanceMeters !== null &&
    Math.abs(summary.distanceMeters - gps.distanceMeters) <= MAX_SUMMARY_DIFFERENCE * gps.distanceMeters;
  const timeFits = summary.runSec > 0 && summary.runSec <= run.elapsedSec + MAX_EXTRA_SEC;
  return {
    ...run,
    distanceMeters: distanceFits ? summary.distanceMeters : gps.distanceMeters,
    runSec: timeFits ? summary.runSec : gps.runSec,
    distanceFrom: distanceFits ? 'file' : 'gps',
    gps,
  };
}
