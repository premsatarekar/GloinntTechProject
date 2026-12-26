export const ROLES = { ADMIN: 'ADMIN', HR: 'HR', MANAGER: 'MANAGER', EMPLOYEE: 'EMPLOYEE' };
export const ROLE_LABELS = { ADMIN: 'Admin', HR: 'HR', MANAGER: 'Manager', EMPLOYEE: 'Employee' };

export const STATUS_LABELS = {
  REQUESTED: 'Requested', APPROVED: 'Approved', REJECTED: 'Rejected', CANCELLED: 'Cancelled',
  DRAFT: 'Draft', SUBMITTED: 'Submitted',
  PLANNED: 'Planned', ACTIVE: 'Active', COMPLETED: 'Completed',
};
// The colour of each status tag. The colours are in styles.css (.tag-amber and so on).
export const STATUS_TONES = {
  REQUESTED: 'amber', SUBMITTED: 'amber', APPROVED: 'green', ACTIVE: 'green', REJECTED: 'red',
  CANCELLED: 'grey', DRAFT: 'grey', PLANNED: 'blue', COMPLETED: 'grey',
};
export const toOptions = (values, labels = STATUS_LABELS) => values.map((value) => ({ value, label: labels[value] }));

export const REQUEST_STATUSES = ['REQUESTED', 'APPROVED', 'REJECTED', 'CANCELLED'];
export const TIMESHEET_STATUSES = ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED'];
export const PROJECT_STATUSES = ['PLANNED', 'ACTIVE', 'COMPLETED', 'CANCELLED'];
export const OPEN_PROJECT_STATUSES = ['PLANNED', 'ACTIVE'];
export const ENTITIES = {
  USER: 'User', DEPARTMENT: 'Department', EMPLOYEE: 'Employee', PROJECT: 'Project',
  ALLOCATION: 'Allocation', LEAVE: 'Leave', TIMESHEET: 'Timesheet',
};
