import './testEnv.js';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach } from 'node:test';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { runMigrations } from '../../scripts/runMigrations.js';
import { app } from '../../src/app.js';
import { db } from '../../src/config/database.js';
import { env } from '../../src/config/env.js';
import { setTodayForTests } from '../../src/utils/dates.js';

export { db };
export const PASSWORD = 'Password@123';
const passwordHash = bcrypt.hashSync(PASSWORD, 4);

// Ids used by every test. A and C belong to manager1, B belongs to manager2.
export const USER = { admin: 1, hr: 2, manager1: 3, manager2: 4, e01: 5, e02: 6, e03: 7 };
export const EMPLOYEE = { e01: 1, e02: 2, e03: 3, manager1: 4, manager2: 5 };
export const PROJECT = { A: 1, B: 2, C: 3 };

const TABLES = [
  'idempotency_records', 'audit_logs', 'time_entries', 'timesheets', 'leave_requests', 'allocation_requests',
  'projects', 'users', 'capacity_history', 'employees', 'departments',
];

async function resetDatabase() {
  if (!env.db.database.endsWith('_test')) throw new Error('Tests may only run on a _test database');
  await db.transaction(async (trx) => {
    await trx.raw('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of TABLES) await trx(table).delete();
    await trx.raw('SET FOREIGN_KEY_CHECKS = 1');
  });

  await db('departments').insert([{ id: 1, name: 'Engineering' }, { id: 2, name: 'Empty department' }]);
  const employee = (id, name, hourlyCost) => ({
    id, name, email: `${name.toLowerCase()}@example.com`, departmentId: 1, designation: 'Developer', dailyCapacityHours: 8, hourlyCost,
  });
  await db('employees').insert([
    employee(1, 'E01', 800), employee(2, 'E02', 750), employee(3, 'E03', 900), employee(4, 'M01', 1500), employee(5, 'M02', 1400),
  ]);
  await db('capacity_history').insert([1, 2, 3, 4, 5].map((id) => ({ employeeId: id, effectiveFrom: '2026-01-01', dailyCapacityHours: 8 })));
  const user = (id, email, role, employeeId = null) => ({ id, email: `${email}@example.com`, role, employeeId, passwordHash });
  await db('users').insert([
    user(1, 'admin', 'ADMIN'), user(2, 'hr', 'HR'), user(3, 'manager1', 'MANAGER', 4), user(4, 'manager2', 'MANAGER', 5),
    user(5, 'employee1', 'EMPLOYEE', 1), user(6, 'employee2', 'EMPLOYEE', 2), user(7, 'employee3', 'EMPLOYEE', 3),
  ]);
  const project = (id, name, managerUserId) => ({
    id, name, managerUserId, startDate: '2026-12-01', endDate: '2027-03-31', budget: 100000, status: 'ACTIVE',
  });
  await db('projects').insert([project(1, 'Project A', 3), project(2, 'Project B', 4), project(3, 'Project C', 3)]);
}

/** Call once at the top of each test file. Every test starts from the same known data. */
export function useTestDatabase({ today = '2027-01-04' } = {}) {
  before(() => runMigrations(env.db.database));
  beforeEach(async () => {
    setTodayForTests(today);
    await resetDatabase();
  });
  after(() => db.destroy());
}

/** Sends requests as one user: as('hr').post('/leaves', body) */
export function as(name) {
  const token = jwt.sign({}, env.jwtSecret, { subject: String(USER[name]) });
  const send = (method, path, body, headers = {}) =>
    request(app)[method](`/api${path}`).set({ Authorization: `Bearer ${token}`, ...headers }).send(body);
  return {
    get: (path) => send('get', path),
    post: (path, body, headers) => send('post', path, body, headers),
    put: (path, body) => send('put', path, body),
    patch: (path, body) => send('patch', path, body),
    delete: (path) => send('delete', path),
    /** Approve, amend and submit need an Idempotency-Key. */
    postOnce: (path, body, key = randomUUID()) => send('post', path, body, { 'Idempotency-Key': key }),
  };
}
export const anonymous = () => request(app);

const insert = async (table, row) => (await db(table).insert(row))[0];

export const addAllocation = (values) =>
  insert('allocation_requests', { startDate: '2027-01-04', endDate: '2027-01-15', status: 'APPROVED', requestedBy: USER.manager1, ...values });
export const addLeave = (values) => insert('leave_requests', { status: 'REQUESTED', requestedBy: USER.e01, ...values });

/** The worked example of the brief: A 60% on 4-15 Jan, B 30% on 11-22 Jan. */
export async function addWorkedExample() {
  const a = await addAllocation({ employeeId: EMPLOYEE.e01, projectId: PROJECT.A, percentage: 60 });
  const b = await addAllocation({
    employeeId: EMPLOYEE.e01, projectId: PROJECT.B, percentage: 30, startDate: '2027-01-11', endDate: '2027-01-22', requestedBy: USER.manager2,
  });
  return { a, b };
}

export async function addTimesheet({ entries = [], ...values }) {
  const id = await insert('timesheets', { weekStart: '2027-01-11', status: 'DRAFT', ...values });
  if (entries.length) await db('time_entries').insert(entries.map((entry) => ({ ...entry, timesheetId: id })));
  return id;
}

export const find = (table, id) => db(table).where({ id }).first();
export const countAudit = async (where) => Number((await db('audit_logs').where(where).count({ total: '*' }).first()).total);
