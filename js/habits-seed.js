// The habits Light starts with (no imports, so the store can use it while loading).
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const WEEKDAYS = [1, 2, 3, 4, 5];

/**
 * Atomic Habits for the starter routine: who each habit makes you (identity), what it follows (habit stacking)
 * and the two-minute version for hard days. Also filled in once for existing habits that still have their starter name.
 */
export const ATOMIC = {
  walk: { identity: 'I am someone who moves every day', cue: 'After I wake up and drink a glass of water', mini: 'Put on my shoes and step outside' },
  aws: { identity: 'I am becoming a cloud engineer', cue: 'After my morning walk', mini: 'Read one page of my AWS notes' },
  cse: { identity: 'I am someone who prepares and passes', cue: 'After dinner', mini: 'Answer five review questions' },
  read: { identity: 'I am a reader', cue: 'After I put my phone in another room', mini: 'Read one page' },
};

/** The habits Light starts with: your 2027 daily routine. */
export const STARTER_HABITS = () => [
  { id: 'walk', name: 'Morning walk', ic: '🏃', days: [...ALL_DAYS], time: '04:45', note: '20 minutes, right after waking up', ...ATOMIC.walk },
  { id: 'aws', name: 'AWS study hour', ic: '☁️', days: [...WEEKDAYS], time: '06:00', note: 'Cloud Practitioner, then Developer Associate', ...ATOMIC.aws },
  { id: 'cse', name: 'Civil Service review', ic: '📝', days: [...WEEKDAYS], time: '19:00', note: 'One hour of review', ...ATOMIC.cse },
  { id: 'read', name: 'Read before bed', ic: '📖', days: [...ALL_DAYS], time: '20:30', note: 'A few pages, phone away', ...ATOMIC.read },
];
