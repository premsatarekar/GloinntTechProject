// Dates are plain 'YYYY-MM-DD' text. This format sorts correctly, so dates can
// be compared with < and >. UTC is used only for calendar maths.
import { appConfig } from '../config/appConfig.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const toMs = (date) => Date.parse(`${date}T00:00:00Z`);
const fromMs = (ms) => new Date(ms).toISOString().slice(0, 10);

let fixedToday = null;

/** Only used by the automated tests, to run them on a known date. */
export function setTodayForTests(date) {
  fixedToday = date;
}

/** Today's date in the business timezone. */
export function today() {
  if (fixedToday) return fixedToday;
  return new Intl.DateTimeFormat('en-CA', { timeZone: appConfig.businessTimezone }).format(new Date());
}

export const addDays = (date, days) => fromMs(toMs(date) + days * DAY_MS);
export const weekday = (date) => new Date(toMs(date)).getUTCDay(); // 0 = Sunday
export const isWorkingDay = (date) => weekday(date) >= 1 && weekday(date) <= 5;
export const isMonday = (date) => weekday(date) === 1;
export const countDays = (from, to) => Math.round((toMs(to) - toMs(from)) / DAY_MS) + 1;
export const maxDate = (a, b) => (a > b ? a : b);
export const minDate = (a, b) => (a < b ? a : b);

/** True only for real calendar dates ('2027-02-30' is false). */
export function isRealDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const ms = toMs(date);
  return !Number.isNaN(ms) && fromMs(ms) === date;
}

/** All Monday-Friday dates between two dates, both included. */
export function listWorkingDays(from, to) {
  const days = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    if (isWorkingDay(date)) days.push(date);
  }
  return days;
}

export function nextWorkingDay(date) {
  let next = addDays(date, 1);
  while (!isWorkingDay(next)) next = addDays(next, 1);
  return next;
}
