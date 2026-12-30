// The habits Light starts with (no imports, so the store can use it while loading).
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const WEEKDAYS = [1, 2, 3, 4, 5];

/** The habits Light starts with: your 2027 daily routine. */
export const STARTER_HABITS = () => [
  { id: 'walk', name: 'Morning walk', ic: '🏃', days: [...ALL_DAYS], time: '04:45', note: '20 minutes, right after waking up' },
  { id: 'aws', name: 'AWS study hour', ic: '☁️', days: [...WEEKDAYS], time: '06:00', note: 'Cloud Practitioner, then Developer Associate' },
  { id: 'cse', name: 'Civil Service review', ic: '📝', days: [...WEEKDAYS], time: '19:00', note: 'One hour of review' },
  { id: 'read', name: 'Read before bed', ic: '📖', days: [...ALL_DAYS], time: '20:30', note: 'A few pages, phone away' },
];
