import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';

dayjs.extend(utc);
dayjs.extend(timezone);

export const BUSINESS_TIMEZONE = 'Asia/Kolkata';
export const API_DATE = 'YYYY-MM-DD';

/** Today in the business timezone, as 'YYYY-MM-DD'. */
export const today = () => dayjs().tz(BUSINESS_TIMEZONE).format(API_DATE);
export const addDays = (date, days) => dayjs(date).add(days, 'day').format(API_DATE);
export const mondayOf = (date) => addDays(date, -((dayjs(date).day() + 6) % 7));
export const toApiDate = (value) => (value ? value.format(API_DATE) : undefined);

export const formatDate = (date) => (date ? dayjs(date).format('D MMM YYYY') : '');
export function formatRange(from, to) {
  if (from === to) return formatDate(from);
  const sameYear = dayjs(from).year() === dayjs(to).year();
  return `${dayjs(from).format(sameYear ? 'D MMM' : 'D MMM YYYY')} to ${formatDate(to)}`;
}
export const formatDateTime = (value) =>
  value ? dayjs.utc(value).tz(BUSINESS_TIMEZONE).format('D MMM YYYY, h:mm A') : '';

/** ₹1,500 for whole amounts, ₹1,500.50 when there are paise. */
export function formatMoney(value) {
  if (value === undefined || value === null) return '';
  const amount = Number(value);
  const digits = Number.isInteger(amount) ? 0 : 2;
  return amount.toLocaleString('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: digits, maximumFractionDigits: digits });
}
export const formatHours = (value) => `${Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })} h`;
export const formatPercent = (value) => (value === null || value === undefined ? 'n/a' : `${value}%`);
