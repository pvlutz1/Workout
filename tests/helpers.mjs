// Builds made-up GPX text. One degree of latitude is 111,194.93 m on the
// sphere the site uses, so moving north gives distances known in advance.
const DEGREES_PER_METER = 1 / 111194.9266;
export const START = '2026-01-02T10:00:00Z';

// Each point is [seconds from start, meters north] and may override any field.
export function point(seconds, meters, fields = {}) {
  return {
    lat: 10 + meters * DEGREES_PER_METER,
    lon: 20,
    time: new Date(Date.parse(START) + seconds * 1000).toISOString(),
    ...fields,
  };
}

function pointXml({ lat, lon, time, ele }) {
  const inside = (ele === undefined ? '' : `<ele>${ele}</ele>`) + (time ? `<time>${time}</time>` : '');
  return `<trkpt lat="${lat}" lon="${lon}">${inside}</trkpt>`;
}

export function gpx(...segments) {
  const body = segments.map((points) => `<trkseg>${points.map(pointXml).join('\n')}</trkseg>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1">
<trk><name>Made up</name>${body}</trk></gpx>`;
}

// A steady run north at 3 m/s with a point every 5 seconds.
export function steady(fromSec, toSec, metersAtStart = 0) {
  const points = [];
  for (let sec = fromSec; sec <= toSec; sec += 5) points.push(point(sec, metersAtStart + (sec - fromSec) * 3));
  return points;
}

const emptyStores = () => ({ exercises: [], workouts: [], sessions: [], rows: [], runs: [], routes: [], settings: [], active: [] });

// Stands in for docs/js/data/database.js, which needs a browser.
export function memoryDatabase() {
  let data = emptyStores();
  return {
    failNext: false,
    saves: 0,
    async readAll({ withRoutes = false } = {}) {
      const { routes, ...others } = structuredClone(data);
      return withRoutes ? { ...others, routes } : others;
    },
    async readRoute(id) {
      return structuredClone(data.routes.find((route) => route.id === id) ?? null);
    },
    async save(records, { replace = false, remove = {} } = {}) {
      if (this.failNext) {
        this.failNext = false;
        throw new Error('Storage is full');
      }
      this.saves += 1;
      const next = replace ? { ...emptyStores(), active: data.active } : data;
      data = Object.fromEntries(Object.entries(next).map(([store, old]) => {
        const byId = new Map(old.map((record) => [record.id, record]));
        for (const record of structuredClone(records[store] ?? [])) byId.set(record.id, record);
        for (const id of remove[store] ?? []) byId.delete(id);
        return [store, [...byId.values()]];
      }));
    },
  };
}

// 1,600 m at 2.5 m/s, exactly a mile in 7:00, then 1,000 m at 2.5 m/s, with a
// point every 5 seconds.
export function fastMileRun() {
  const MILE = 1609.344;
  const metersAt = (sec) => {
    if (sec <= 640) return sec * 2.5;
    if (sec <= 1060) return 1600 + ((sec - 640) * MILE) / 420;
    return 1600 + MILE + (sec - 1060) * 2.5;
  };
  return gpx(Array.from({ length: 293 }, (_, index) => point(index * 5, metersAt(index * 5))));
}

// Finished workouts, for the tests of the history and the charts.
export const NO_WEIGHT = { kind: 'none' };
export const bell = (value, count = 1) => ({ kind: 'kettlebell', count, value, unit: 'lb' });
export const planItem = (exerciseName, changes = {}) => ({
  exerciseId: `starter-${exerciseName}`, exerciseName, target: { kind: 'reps', reps: 10 }, load: NO_WEIGHT, side: 'both',
  level: 'beginner', equipment: [], ...changes,
});
export function finishedWorkout({ id, startedAt, blocks, results, workoutId = 'w1', name = 'Test circuit', durationSec = 600, ...changes }) {
  return {
    id, workoutId, workoutName: name, startedAt, timeZone: 'UTC', durationSec, status: 'complete',
    plan: { name, note: '', blocks }, events: [{ type: 'start', at: startedAt }], results, effort: null, note: '',
    createdAt: startedAt, updatedAt: startedAt, ...changes,
  };
}
// Slots of two movements. reps is a list for each set: [swings, pull-ups].
export function slotsWorkout({ reps, load = bell(50), slotSec = 60, ...rest }) {
  return finishedWorkout({
    blocks: [{
      id: 'b1', type: 'circuit', pace: 'slots', sets: reps.length, breakSec: 60, roundsPerSet: 1,
      items: [planItem('Swing', { load, slotSec }), planItem('Pull-Up', { slotSec })],
    }],
    results: [{
      blockId: 'b1',
      entries: reps.flatMap((set, at) => set.map((count, itemIndex) =>
        ({ itemIndex, set: at, round: 0, reps: count, load: itemIndex === 0 ? load : NO_WEIGHT }))),
    }],
    ...rest,
  });
}
export const finishedRow = (id, startedAt, durationSec, changes = {}) => ({
  id, startedAt, timeZone: 'UTC', pieceType: '500m', targetMeters: 500, targetSec: null, durationSec, pausedSec: 0,
  distanceMeters: 500, strokes: null, strokeRate: null, resistance: null, note: '', createdAt: startedAt, updatedAt: startedAt, ...changes,
});
export const finishedRun = (id, startedAt, miles, runSec, changes = {}) => ({
  id, startedAt, timeZone: 'UTC', source: 'manual', distanceMeters: miles * 1609.344, runSec, elapsedSec: null, gps: null, original: null,
  bests: { mile: null, '5k': null, '10k': null }, droppedPoints: 0, note: '', createdAt: startedAt, updatedAt: startedAt, ...changes,
});
