// Settings that belong to whoever hosts Light, not to one device.
// Nothing in here is secret: a Google OAuth *web* client ID is public by design (it ends up in every page that uses it).
// Never put a client secret, API key or password in this file.

/**
 * Google OAuth web client ID for Calendar sync, e.g. '1234567890-abc123.apps.googleusercontent.com'.
 * Leave it empty to paste the ID on the Calendar page instead (Focus → Calendar); that copy stays on the device.
 * See "Google Calendar" in README.md for how to create one.
 */
export const GOOGLE_CLIENT_ID = '';
