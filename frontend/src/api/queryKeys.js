// First part of every query key. Refreshing 'employees' refreshes all employee lists.
export const KEYS = {
  me: 'me',
  users: 'users',
  departments: 'departments',
  employees: 'employees',
  projects: 'projects',
  allocations: 'allocations',
  schedule: 'schedule',
  leaves: 'leaves',
  timesheets: 'timesheets',
  reports: 'reports',
  dashboard: 'dashboard',
  audit: 'audit',
};

// After a change in one area, all of these must load fresh data.
export const AFFECTED_BY = {
  users: [KEYS.users, KEYS.projects, KEYS.audit],
  departments: [KEYS.departments, KEYS.employees, KEYS.reports, KEYS.audit],
  employees: [KEYS.employees, KEYS.departments, KEYS.users, KEYS.schedule, KEYS.reports, KEYS.dashboard, KEYS.audit],
  projects: [KEYS.projects, KEYS.allocations, KEYS.schedule, KEYS.timesheets, KEYS.reports, KEYS.dashboard, KEYS.audit],
  allocations: [KEYS.allocations, KEYS.projects, KEYS.employees, KEYS.schedule, KEYS.timesheets, KEYS.reports, KEYS.dashboard, KEYS.audit],
  leaves: [KEYS.leaves, KEYS.employees, KEYS.schedule, KEYS.timesheets, KEYS.reports, KEYS.dashboard, KEYS.audit],
  timesheets: [KEYS.timesheets, KEYS.projects, KEYS.reports, KEYS.dashboard, KEYS.audit],
};
