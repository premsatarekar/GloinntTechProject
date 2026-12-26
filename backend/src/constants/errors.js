// Every error the API can return, in one place: [HTTP status, message].
// The key is the stable "code" that the frontend can rely on.
export const ERRORS = {
  // 400: the request itself is wrong
  VALIDATION_ERROR: [400, 'Please check the highlighted fields.'],
  INVALID_JSON: [400, 'The request body is not valid JSON.'],
  NO_WORKING_DAYS: [400, 'The selected dates have no working days (Monday to Friday).'],
  START_DATE_IN_PAST: [400, 'The start date must be today or later.'],
  OUTSIDE_PROJECT_DATES: [400, 'The dates must be inside the project start and end dates.'],
  INVALID_END_DATE: [400, 'Pick a date inside the allocation that is today or later.'],
  DATE_RANGE_TOO_LONG: [400, 'The selected date range is too long.'],
  WEEK_START_NOT_MONDAY: [400, 'A timesheet week must start on a Monday.'],
  FUTURE_WEEK: [400, 'You cannot create a timesheet for a future week.'],
  INVALID_ENTRY_DATE: [400, 'Hours can only be added on working days of this week, up to today.'],
  DUPLICATE_ENTRY_IN_REQUEST: [400, 'Each project can appear only once per day.'],
  IDEMPOTENCY_KEY_REQUIRED: [400, 'The Idempotency-Key header is required for this action.'],
  INVALID_REFERENCE: [400, 'A selected record does not exist.'],
  EMPLOYEE_PROFILE_REQUIRED: [400, 'Your account is not linked to an employee profile.'],
  MANAGER_ROLE_REQUIRED: [400, 'The project manager must be an active user with the Manager role.'],

  // 401 and 403: who you are, and what you may do
  UNAUTHENTICATED: [401, 'Please sign in to continue.'],
  SESSION_EXPIRED: [401, 'Your session has expired. Please sign in again.'],
  INVALID_CREDENTIALS: [401, 'The email or password is not correct.'],
  FORBIDDEN: [403, 'You do not have permission to do this.'],
  SELF_APPROVAL: [403, 'You cannot decide on your own request.'],

  // 404
  NOT_FOUND: [404, 'This record was not found.'],
  ROUTE_NOT_FOUND: [404, 'This API route does not exist.'],

  // 409: the request is fine, but it clashes with the current data
  VERSION_CONFLICT: [409, 'Someone else changed this record. The latest version has been loaded, please try again.'],
  IDEMPOTENCY_CONFLICT: [409, 'This request key was already used with different data.'],
  DUPLICATE_RECORD: [409, 'A record with the same value already exists.'],
  EMAIL_IN_USE: [409, 'This email is already in use.'],
  DEPARTMENT_NAME_IN_USE: [409, 'A department with this name already exists.'],
  EMPLOYEE_ALREADY_LINKED: [409, 'This employee already has a user account.'],
  RECORD_IN_USE: [409, 'This record is used by other records and cannot be removed.'],
  INVALID_STATUS: [409, 'This action is not allowed in the current status.'],
  EMPLOYEE_INACTIVE: [409, 'This employee is not active.'],
  DEPARTMENT_INACTIVE: [409, 'This department is not active.'],
  EMPLOYEE_HAS_ACTIVE_WORK: [409, 'This employee still has active work, so this change is blocked.'],
  DEPARTMENT_NOT_EMPTY: [409, 'Move or deactivate the employees of this department first.'],
  USER_MANAGES_PROJECTS: [409, 'This user still manages open projects. Assign another manager first.'],
  CANNOT_CHANGE_SELF: [409, 'You cannot change the role or status of your own account.'],
  PROJECT_CLOSED: [409, 'This project is completed or cancelled.'],
  PROJECT_DATES_LOCKED: [409, 'Only planned projects can change dates.'],
  PROJECT_DATES_CONFLICT: [409, 'Some allocations fall outside the new project dates.'],
  PROJECT_HAS_OPEN_WORK: [409, 'Finish the open work of this project first.'],
  CAPACITY_EXCEEDED: [409, 'The employee does not have enough free capacity.'],
  LEAVE_CONFLICT: [409, 'The employee has approved leave on these dates.'],
  ALLOCATION_CONFLICT: [409, 'The employee has approved project work on these dates.'],
  DUPLICATE_ALLOCATION: [409, 'The employee already has an approved allocation on this project for these dates.'],
  LEAVE_OVERLAP: [409, 'There is already a leave request for these dates.'],
  ALLOCATION_HAS_TIME: [409, 'Submitted or approved hours exist on the days you want to release.'],
  TIMESHEET_EXISTS: [409, 'A timesheet for this week already exists.'],
  TIMESHEET_EMPTY: [409, 'Add at least one entry before submitting.'],
  TIMESHEET_INVALID: [409, 'Some entries do not match the approved allocations.'],

  // 500 and 503
  DATABASE_UNAVAILABLE: [503, 'The database is not reachable. Check that MySQL is running.'],
  INTERNAL_ERROR: [500, 'Something went wrong on the server. Please try again.'],
};
