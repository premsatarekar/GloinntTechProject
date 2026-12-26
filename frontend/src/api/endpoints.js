// Every backend address used by the app.
export const ENDPOINTS = {
  auth: { login: '/auth/login', me: '/auth/me' },
  users: { list: '/users', one: (id) => `/users/${id}` },
  departments: { list: '/departments', one: (id) => `/departments/${id}` },
  employees: { list: '/employees', one: (id) => `/employees/${id}` },
  projects: {
    list: '/projects',
    one: (id) => `/projects/${id}`,
    transition: (id) => `/projects/${id}/transition`,
    allocations: (id) => `/projects/${id}/allocations`,
  },
  allocations: {
    list: '/allocations',
    schedule: '/allocations/schedule',
    preview: '/allocations/preview',
    action: (id, action) => `/allocations/${id}/${action}`,
  },
  leaves: { list: '/leaves', action: (id, action) => `/leaves/${id}/${action}` },
  timesheets: {
    list: '/timesheets',
    one: (id) => `/timesheets/${id}`,
    entries: (id) => `/timesheets/${id}/entries`,
    action: (id, action) => `/timesheets/${id}/${action}`,
  },
  reports: { utilization: '/reports/utilization', projectCosts: '/reports/project-costs' },
  dashboard: '/dashboard/summary',
  auditLogs: '/audit-logs',
};
