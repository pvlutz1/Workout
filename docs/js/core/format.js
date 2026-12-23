const METERS_PER_MILE = 1609.344;

export function formatClock(seconds) {
  const total = Math.round(seconds);
  const two = (number) => String(number).padStart(2, '0');
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  return hours > 0
    ? `${hours}:${two(minutes)}:${two(total % 60)}`
    : `${minutes}:${two(total % 60)}`;
}

export function formatMiles(meters) {
  return `${(meters / METERS_PER_MILE).toFixed(2)} mi`;
}

export function formatPace(seconds, meters) {
  return `${formatClock(seconds / (meters / METERS_PER_MILE))} /mi`;
}
