import { http } from './client';
import { ENDPOINTS as url } from './endpoints';

// One object per resource. Pages never call Axios directly.
const listOf = (path) => (params, signal) => http.list(path, params, signal);

export const authApi = {
  login: (body) => http.post(url.auth.login, body),
  me: (signal) => http.get(url.auth.me, {}, signal),
};

export const usersApi = {
  list: listOf(url.users.list),
  create: (body) => http.post(url.users.list, body),
  update: ({ id, ...body }) => http.patch(url.users.one(id), body),
};

export const departmentsApi = {
  list: listOf(url.departments.list),
  create: (body) => http.post(url.departments.list, body),
  update: ({ id, ...body }) => http.patch(url.departments.one(id), body),
  remove: (id) => http.delete(url.departments.one(id)),
};

export const employeesApi = {
  list: listOf(url.employees.list),
  create: (body) => http.post(url.employees.list, body),
  update: ({ id, ...body }) => http.patch(url.employees.one(id), body),
  deactivate: (id) => http.delete(url.employees.one(id)),
};

export const projectsApi = {
  list: listOf(url.projects.list),
  get: (id, signal) => http.get(url.projects.one(id), {}, signal),
  allocations: (id, params, signal) => http.list(url.projects.allocations(id), params, signal),
  create: (body) => http.post(url.projects.list, body),
  update: ({ id, ...body }) => http.patch(url.projects.one(id), body),
  transition: ({ id, ...body }) => http.post(url.projects.transition(id), body),
};

export const allocationsApi = {
  list: listOf(url.allocations.list),
  schedule: listOf(url.allocations.schedule),
  preview: (params, signal) => http.get(url.allocations.preview, params, signal),
  create: (body) => http.post(url.allocations.list, body),
  approve: ({ id, idempotencyKey, ...body }) => http.postOnce(url.allocations.action(id, 'approve'), body, idempotencyKey),
  amend: ({ id, idempotencyKey, ...body }) => http.postOnce(url.allocations.action(id, 'amend'), body, idempotencyKey),
  reject: ({ id, ...body }) => http.post(url.allocations.action(id, 'reject'), body),
  cancel: ({ id, ...body }) => http.post(url.allocations.action(id, 'cancel'), body),
  end: ({ id, ...body }) => http.post(url.allocations.action(id, 'end'), body),
};

export const leavesApi = {
  list: listOf(url.leaves.list),
  create: (body) => http.post(url.leaves.list, body),
  approve: ({ id, idempotencyKey, ...body }) => http.postOnce(url.leaves.action(id, 'approve'), body, idempotencyKey),
  reject: ({ id, ...body }) => http.post(url.leaves.action(id, 'reject'), body),
  cancel: ({ id, ...body }) => http.post(url.leaves.action(id, 'cancel'), body),
};

export const timesheetsApi = {
  list: listOf(url.timesheets.list),
  get: (id, signal) => http.get(url.timesheets.one(id), {}, signal),
  create: (body) => http.post(url.timesheets.list, body),
  saveEntries: ({ id, ...body }) => http.put(url.timesheets.entries(id), body),
  submit: ({ id, idempotencyKey, ...body }) => http.postOnce(url.timesheets.action(id, 'submit'), body, idempotencyKey),
  approve: ({ id, idempotencyKey, ...body }) => http.postOnce(url.timesheets.action(id, 'approve'), body, idempotencyKey),
  reject: ({ id, ...body }) => http.post(url.timesheets.action(id, 'reject'), body),
  reopen: ({ id, ...body }) => http.post(url.timesheets.action(id, 'reopen'), body),
};

export const reportsApi = {
  utilization: (params, signal) => http.get(url.reports.utilization, params, signal),
  projectCosts: (params, signal) => http.get(url.reports.projectCosts, params, signal),
  dashboard: (signal) => http.get(url.dashboard, {}, signal),
  auditLogs: listOf(url.auditLogs),
};
