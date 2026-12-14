/*
  The few things that make this app yours, read from environment variables (see .env.example and SETUP.md).
  Everything else about the family (the baby's name and birthday) is set inside the app, under You.
*/

/** What the app is called everywhere people see it: home screen, tab titles, emails. */
export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME?.trim() || "Nest";

/**
 * The family's time zone, as an IANA name like "America/New_York" or "Europe/London". It decides what
 * "today" is for letters, monthly portraits and the Sunday email. Server-side only.
 */
export const timeZone = () => process.env.APP_TIME_ZONE?.trim() || "UTC";
