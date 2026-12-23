// A timer is a plan plus the time it started. Everything else is worked out
// from the current time, so it is right after the phone has been locked.
export const COUNT_IN_SEC = 3;
export const TOO_LATE_SEC = 1;
export const PLAN_AHEAD_SEC = 0.4;

export function timerState({ totalSec }, startedAtMs, nowMs) {
  const elapsedSec = Math.min(totalSec, Math.max(0, (nowMs - startedAtMs) / 1000));
  return { elapsedSec, remainingSec: totalSec - elapsedSec, done: elapsedSec >= totalSec };
}

// Sounds due after `fromSec` and up to `toSec`. Ones missed by more than a
// second are left out, so unlocking the phone doesn't set off a burst.
export function cuesBetween({ totalSec, phaseSec }, fromSec, toSec) {
  const cues = [];
  const first = Math.ceil(Math.max(fromSec, toSec - TOO_LATE_SEC));
  for (let atSec = first; atSec <= toSec; atSec += 1) {
    if (atSec <= fromSec || atSec === 0) continue;
    const left = (phaseSec - (atSec % phaseSec)) % phaseSec;
    if (atSec === totalSec) cues.push({ atSec, kind: 'finish' });
    else if (left === 0) cues.push({ atSec, kind: 'change' });
    else if (left <= COUNT_IN_SEC) cues.push({ atSec, kind: 'count' });
  }
  return cues;
}

// Cues to hand to the sound clock now. Checks run unevenly, so each cue is
// handed over a little early with the exact time left until it is due.
export function nextCues(plan, plannedUpTo, elapsedSec) {
  const upTo = Math.min(plan.totalSec, elapsedSec + PLAN_AHEAD_SEC);
  const cues = cuesBetween(plan, plannedUpTo, upTo).map(({ atSec, kind }) => ({
    kind,
    delaySec: Math.max(0, atSec - elapsedSec),
  }));
  return { cues, plannedUpTo: Math.max(plannedUpTo, upTo) };
}
