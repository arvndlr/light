// Light — main navigation.
// Phones show four everyday tabs plus a More button; the rest open from a More sheet.
// The laptop side rail has room, so it still shows every tab.

/** Every top-level page: [id, icon, name]. Order is the side-rail order. */
export const TABS = [['today', 'sun', 'Today'], ['habits', 'checkCircle', 'Habits'], ['focus', 'timer', 'Focus'], ['money', 'wallet', 'Money'], ['time', 'clock', 'Time'], ['calendar', 'calendar', 'Calendar'], ['feed', 'sparkles', 'Feed'], ['me', 'user', 'Me'], ['grow', 'sprout', 'Grow']];

/** The four you use every day (tick, focus, log spending) stay on the bottom bar. */
export const MAIN_TABS = ['today', 'habits', 'focus', 'money'];

/** Everything else lives under More, with a line saying what's inside. */
export const MORE_TABS = TABS.filter(([id]) => !MAIN_TABS.includes(id));
export const MORE_INFO = {
  time: 'Your schedule and where your hours go',
  calendar: 'Your Google Calendar and booked deep work',
  feed: 'Stories, wisdom, laughs and quizzes',
  me: 'Who you are, future you and stats',
  grow: 'Fitness, health, comedy, EQ, freedom, journal',
};

/**
 * Simple mode (Settings → "Show more features" off, the default): pages listed here would be tucked away.
 * Arvin still wants Time, Feed, Me and Grow under More, so no page is tucked away for now;
 * simple mode only trims the cards inside the pages.
 * Nothing is deleted. Their data stays, and turning the setting on brings them back.
 */
export const EXTRA_TABS = [];
/** Pages shown in a mode: every page, or every page but the extras in simple mode. */
export const shownTabs = (simple) => TABS.filter(([id]) => !simple || !EXTRA_TABS.includes(id));
/** What the More sheet lists in a mode. */
export const moreTabs = (simple) => shownTabs(simple).filter(([id]) => !MAIN_TABS.includes(id));

export const isTab = (id) => TABS.some(([t]) => t === id);
export const isMain = (id) => MAIN_TABS.includes(id);
export const inMore = (id) => isTab(id) && !isMain(id);
