// A saved route: segments of [secondsFromStart, latitude, longitude, elevation].
import { metersBetween } from './run.js';

const round = (value, decimals) => Number(value.toFixed(decimals));

// segments are the good points of a run, as measureRun returns them.
export function makeRoute(segments) {
  const start = segments[0][0].time;
  return segments.map((points) => points.map(({ time, lat, lon, ele }) =>
    [round((time - start) / 1000, 1), round(lat, 6), round(lon, 6), ele === null ? null : round(ele, 1)]));
}

// Every point as { sec, meters }, with meters counted from the start. The
// distance across a segment break doesn't count, but its time does.
function track(route) {
  let meters = 0;
  return route.flatMap((points) => points.map(([sec, lat, lon], index) => {
    if (index > 0) {
      const [, previousLat, previousLon] = points[index - 1];
      meters += metersBetween({ lat: previousLat, lon: previousLon }, { lat, lon });
    }
    return { sec, meters };
  }));
}

function secAt(target, before, after) {
  const part = (target - before.meters) / (after.meters - before.meters);
  return before.sec + part * (after.sec - before.sec);
}

// The shortest time for each length, or null where the route is too short.
// The route is stretched to totalMeters first. A route that is short by up to
// maxShortfall meters counts as the whole length. Pauses count as time.
export function fastestSecs(route, lengths, totalMeters, maxShortfall = 0) {
  const points = track(route);
  const last = points.at(-1);
  const scale = totalMeters / last.meters;
  return lengths.map((wanted) => {
    if (totalMeters + maxShortfall < wanted) return null;
    const length = Math.min(wanted / scale, last.meters);
    let fastest = last.sec - points[0].sec;
    // The fastest stretch always starts or ends exactly at a point.
    for (let start = 0, end = 0; start < points.length; start += 1) {
      const target = points[start].meters + length;
      while (end < points.length && points[end].meters < target) end += 1;
      if (end === points.length) break;
      fastest = Math.min(fastest, secAt(target, points[end - 1], points[end]) - points[start].sec);
    }
    for (let start = 0, end = 0; end < points.length; end += 1) {
      const target = points[end].meters - length;
      if (target < 0) continue;
      while (points[start + 1].meters <= target) start += 1;
      fastest = Math.min(fastest, points[end].sec - secAt(target, points[start], points[start + 1]));
    }
    return fastest;
  });
}

// The route as lines that fit in a square of `size`, north up, with `margin`
// around it. Returns { width, height, lines, start, end }.
export function drawRoute(route, size, margin) {
  const all = route.flat();
  const [, firstLat, firstLon] = all[0];
  const shrink = Math.cos((firstLat * Math.PI) / 180); // a degree of longitude is shorter away from the equator
  const place = ([, lat, lon]) => {
    const east = ((lon - firstLon + 540) % 360) - 180; // also right across the date line
    return [east * shrink, -lat];
  };
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of all.map(place)) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  const scale = (size - 2 * margin) / Math.max(right - left, bottom - top);
  const fit = (point) => {
    const [x, y] = place(point);
    return [round((x - left) * scale + margin, 1), round((y - top) * scale + margin, 1)];
  };
  return {
    width: round((right - left) * scale + 2 * margin, 1),
    height: round((bottom - top) * scale + 2 * margin, 1),
    lines: route.map((points) => points.map(fit)),
    start: fit(all[0]),
    end: fit(all.at(-1)),
  };
}

const isPoint = (point) => Array.isArray(point) && point.length === 4 &&
  point.slice(0, 3).every(Number.isFinite) && point[0] >= 0 && Math.abs(point[1]) <= 90 && Math.abs(point[2]) <= 180 &&
  (point[3] === null || Number.isFinite(point[3]));
export const isRoute = (segments) => Array.isArray(segments) && segments.length > 0 &&
  segments.every((points) => Array.isArray(points) && points.length > 0 && points.every(isPoint));
