import { db, withTransaction } from '../../config/database.js';
import { ENTITY, REQUEST_STATUS, ROLES, TIMESHEET_STATUS } from '../../constants/enums.js';
import { audit } from '../../shared/audit.js';
import { checkVersion, lockRow, updateWithVersion } from '../../shared/locks.js';
import { AppError } from '../../utils/AppError.js';
import { nextWorkingDay, today } from '../../utils/dates.js';
import { likeText, paginate } from '../../utils/pagination.js';

const canSeeCost = (user) => [ROLES.ADMIN, ROLES.HR].includes(user.role);

const COLUMNS = [
  'e.id', 'e.name', 'e.email', 'e.departmentId', 'd.name as departmentName', 'e.designation',
  'e.dailyCapacityHours', 'e.active', 'e.version', 'e.deletedAt', 'e.createdAt',
];
const columnsFor = (user) => (canSeeCost(user) ? [...COLUMNS, 'e.hourlyCost'] : COLUMNS);
const employeesQuery = (connection = db) => connection('employees as e').join('departments as d', 'd.id', 'e.departmentId');
const toEmployee = (row) => ({ ...row, active: Boolean(row.active) });

const auditFields = ({ name, email, departmentId, designation, dailyCapacityHours, hourlyCost }) => ({
  name, email, departmentId, designation, dailyCapacityHours, hourlyCost,
});

export async function listEmployees(user, filters) {
  const query = employeesQuery();
  if (user.role === ROLES.EMPLOYEE) query.where('e.id', user.employeeId);
  if (filters.search) {
    const text = likeText(filters.search);
    query.where((search) =>
      search.where('e.name', 'like', text).orWhere('e.email', 'like', text).orWhere('e.designation', 'like', text),
    );
  }
  if (filters.departmentId) query.where('e.departmentId', filters.departmentId);
  if (filters.capacity) query.where('e.dailyCapacityHours', filters.capacity);
  if (filters.status !== 'all') query.where('e.active', filters.status === 'active');

  const { rows, meta } = await paginate(query, filters, {
    columns: columnsFor(user),
    sortColumns: {
      name: 'e.name', email: 'e.email', designation: 'e.designation',
      dailyCapacityHours: 'e.dailyCapacityHours', createdAt: 'e.createdAt',
    },
    tieBreaker: 'e.id',
  });
  return { rows: rows.map(toEmployee), meta };
}

export async function getEmployee(user, id, connection = db) {
  if (user.role === ROLES.EMPLOYEE && user.employeeId !== id) throw new AppError('FORBIDDEN');
  const employee = await employeesQuery(connection).where('e.id', id).first(columnsFor(user));
  if (!employee) throw new AppError('NOT_FOUND');
  return toEmployee(employee);
}

/** Locks the department too, so it cannot be removed while we add someone to it. */
async function requireActiveDepartment(trx, id) {
  const department = await trx('departments').where({ id }).forUpdate().first();
  if (!department) throw new AppError('INVALID_REFERENCE');
  if (!department.active) throw new AppError('DEPARTMENT_INACTIVE');
}

export function createEmployee(user, body) {
  return withTransaction(async (trx) => {
    await requireActiveDepartment(trx, body.departmentId);
    const [id] = await trx('employees').insert(body);
    await trx('capacity_history').insert({
      employeeId: id, effectiveFrom: today(), dailyCapacityHours: body.dailyCapacityHours,
    });
    await audit.write(trx, {
      user, entityType: ENTITY.EMPLOYEE, entityId: id, action: 'CREATE', after: auditFields(body), employeeId: id,
    });
    return getEmployee(user, id, trx);
  });
}

/** Lists the work that blocks a capacity change or a deactivation. */
async function findActiveWork(trx, employeeId) {
  const allocations = await trx('allocation_requests')
    .where({ employeeId, status: REQUEST_STATUS.APPROVED })
    .whereRaw('COALESCE(effectiveEndDate, endDate) >= ?', [today()])
    .count({ total: '*' }).first();
  const timesheets = await trx('timesheets')
    .where({ employeeId, status: TIMESHEET_STATUS.SUBMITTED })
    .count({ total: '*' }).first();
  const leaves = await trx('leave_requests')
    .where({ employeeId, status: REQUEST_STATUS.APPROVED })
    .where('endDate', '>=', today())
    .count({ total: '*' }).first();
  return { allocations: allocations.total, submittedTimesheets: timesheets.total, leaves: leaves.total };
}

export function updateEmployee(user, id, { version, ...changes }) {
  return withTransaction(async (trx) => {
    if (changes.departmentId) await requireActiveDepartment(trx, changes.departmentId);
    const employee = await lockRow(trx, 'employees', id);
    checkVersion(employee, version);
    if (!employee.active) throw new AppError('EMPLOYEE_INACTIVE');

    const newCapacity = changes.dailyCapacityHours;
    if (newCapacity && newCapacity !== employee.dailyCapacityHours) {
      const { allocations, submittedTimesheets } = await findActiveWork(trx, id);
      if (allocations || submittedTimesheets) {
        throw new AppError('EMPLOYEE_HAS_ACTIVE_WORK', { blockers: { allocations, submittedTimesheets } });
      }
      // Old days keep the old capacity; the new one starts on the next working day.
      await trx('capacity_history')
        .insert({ employeeId: id, effectiveFrom: nextWorkingDay(today()), dailyCapacityHours: newCapacity })
        .onConflict(['employeeId', 'effectiveFrom'])
        .merge(['dailyCapacityHours']);
    }

    await updateWithVersion(trx, 'employees', employee, changes);
    await audit.write(trx, {
      user, entityType: ENTITY.EMPLOYEE, entityId: id, action: 'UPDATE', employeeId: id,
      before: auditFields(employee), after: auditFields({ ...employee, ...changes }),
    });
    return getEmployee(user, id, trx);
  });
}

/** Soft delete: the row stays, so old timesheets, costs and history still work. */
export function deactivateEmployee(user, id) {
  return withTransaction(async (trx) => {
    const employee = await lockRow(trx, 'employees', id);
    if (!employee.active) throw new AppError('EMPLOYEE_INACTIVE');

    const blockers = await findActiveWork(trx, id);
    if (Object.values(blockers).some((total) => total > 0)) {
      throw new AppError('EMPLOYEE_HAS_ACTIVE_WORK', { blockers });
    }

    await updateWithVersion(trx, 'employees', employee, { active: 0, deletedAt: trx.fn.now() });
    await trx('users').where({ employeeId: id }).update({ active: 0 });
    await audit.write(trx, {
      user, entityType: ENTITY.EMPLOYEE, entityId: id, action: 'DEACTIVATE', employeeId: id,
      before: { active: true }, after: { active: false },
    });
  });
}
