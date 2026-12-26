// Fixed settings of the app. Only secrets and machine-specific values go in .env.
export const appConfig = {
  businessTimezone: 'Asia/Kolkata',
  businessUtcOffsetMinutes: 330,
  tokenLifetime: '8h',
  passwordHashRounds: 10,
  defaultPageSize: 10,
  maxPageSize: 100,
  maxReportDays: 366,
  maxScheduleDays: 62,
  maxDeadlockRetries: 3,
};
