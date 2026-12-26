import { AppError } from '../utils/AppError.js';

// MySQL error code -> our error code
const DATABASE_ERRORS = {
  ER_DUP_ENTRY: 'DUPLICATE_RECORD',
  ER_NO_REFERENCED_ROW_2: 'INVALID_REFERENCE',
  ER_ROW_IS_REFERENCED_2: 'RECORD_IN_USE',
  ECONNREFUSED: 'DATABASE_UNAVAILABLE',
  ER_ACCESS_DENIED_ERROR: 'DATABASE_UNAVAILABLE',
  ER_BAD_DB_ERROR: 'DATABASE_UNAVAILABLE',
  PROTOCOL_CONNECTION_LOST: 'DATABASE_UNAVAILABLE',
};

// Unique index name -> a more helpful error code
const UNIQUE_INDEX_ERRORS = {
  uq_users_email: 'EMAIL_IN_USE',
  uq_employees_email: 'EMAIL_IN_USE',
  uq_users_employee: 'EMPLOYEE_ALREADY_LINKED',
  uq_departments_name: 'DEPARTMENT_NAME_IN_USE',
  uq_timesheets_employee_week: 'TIMESHEET_EXISTS',
};

function toAppError(error) {
  if (error instanceof AppError) return error;
  if (error.type === 'entity.parse.failed') return new AppError('INVALID_JSON');
  if (error.code === 'ER_DUP_ENTRY') {
    const indexName = Object.keys(UNIQUE_INDEX_ERRORS).find((name) => error.sqlMessage?.includes(name));
    if (indexName) return new AppError(UNIQUE_INDEX_ERRORS[indexName]);
  }
  if (DATABASE_ERRORS[error.code]) return new AppError(DATABASE_ERRORS[error.code]);
  return new AppError('INTERNAL_ERROR');
}

export function notFoundHandler() {
  throw new AppError('ROUTE_NOT_FOUND');
}

/** The only place that sends error responses. */
// eslint-disable-next-line no-unused-vars
export function errorHandler(error, req, res, next) {
  const appError = toAppError(error);
  // Full details go to the terminal only, never to the browser.
  if (appError.status >= 500) console.error(`${req.method} ${req.path}`, error);

  res.status(appError.status).json({
    success: false,
    error: { code: appError.code, message: appError.message, details: appError.details },
  });
}
