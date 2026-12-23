// One list of everything that was done (SPEC.md section 3.7).
export const ENTRY_TYPES = [
  { value: 'workout', label: 'Workouts' },
  { value: 'row', label: 'Rows' },
  { value: 'run', label: 'Runs' },
];

const asEntries = (type, records) => records.map((record) => ({ type, record }));

// Newest first. type is one of the types above, or null for all.
export const listHistory = ({ sessions, rows, runs }, type = null) => [
  ...asEntries('workout', sessions), ...asEntries('row', rows), ...asEntries('run', runs),
].filter((entry) => type === null || entry.type === type)
  .sort((a, b) => b.record.startedAt.localeCompare(a.record.startedAt));
