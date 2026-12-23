export const METERS_PER_MILE = 1609.344;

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

export function formatTenths(seconds) {
  const tenths = Math.round(seconds * 10);
  return `${formatClock(Math.floor(tenths / 10))}.${tenths % 10}`;
}

export const formatMeters = (meters) => `${Math.round(meters).toLocaleString('en-US')} m`;

// A typed number, or NaN. "2,000" is two thousand, and "0,5" is a half.
export function parseNumber(text) {
  const typed = text.trim();
  if (typed === '') return NaN;
  const isThousands = /^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(typed);
  return Number(isThousands ? typed.replaceAll(',', '') : typed.replace(',', '.'));
}
