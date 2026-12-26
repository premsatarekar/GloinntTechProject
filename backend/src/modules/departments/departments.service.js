import { db, withTransaction } from '../../config/database.js';
import { ENTITY } from '../../constants/enums.js';
import { audit } from '../../shared/audit.js';
import { lockRow } from '../../shared/locks.js';
import { AppError } from '../../utils/AppError.js';
import { likeText, paginate } from '../../utils/pagination.js';

const toDepartment = (row) => ({ ...row, active: Boolean(row.active) });

export async function listDepartments(filters) {
  const query = db('departments as d');
  if (filters.search) query.where('d.name', 'like', likeText(filters.search));
  if (filters.status !== 'all') query.where('d.active', filters.status === 'active');

  const employeeCount = db('employees as e')
    .whereRaw('e.departmentId = d.id')
    .whereNull('e.deletedAt')
    .count('*')
    .as('employeeCount');

  const { rows, meta } = await paginate(query, filters, {
    columns: ['d.id', 'd.name', 'd.active', 'd.createdAt', employeeCount],
    sortColumns: { name: 'd.name', createdAt: 'd.createdAt' },
    tieBreaker: 'd.id',
  });
  return { rows: rows.map(toDepartment), meta };
}

export function createDepartment(user, { name }) {
  return withTransaction(async (trx) => {
    const [id] = await trx('departments').insert({ name });
    await audit.write(trx, { user, entityType: ENTITY.DEPARTMENT, entityId: id, action: 'CREATE', after: { name } });
    return { id, name, active: true, employeeCount: 0 };
  });
}

export function updateDepartment(user, id, changes) {
  return withTransaction(async (trx) => {
    const before = toDepartment(await lockRow(trx, 'departments', id));
    await trx('departments').where({ id }).update(changes);
    const after = { ...before, ...changes };
    await audit.write(trx, {
      user, entityType: ENTITY.DEPARTMENT, entityId: id, action: 'UPDATE',
      before: { name: before.name, active: before.active }, after: { name: after.name, active: after.active },
    });
    return after;
  });
}

export function removeDepartment(user, id) {
  return withTransaction(async (trx) => {
    const department = await lockRow(trx, 'departments', id);
    if (!department.active) throw new AppError('INVALID_STATUS');

    const employee = await trx('employees').where({ departmentId: id }).whereNull('deletedAt').first('id');
    if (employee) throw new AppError('DEPARTMENT_NOT_EMPTY');

    await trx('departments').where({ id }).update({ active: 0 });
    await audit.write(trx, {
      user, entityType: ENTITY.DEPARTMENT, entityId: id, action: 'DEACTIVATE',
      before: { active: true }, after: { active: false },
    });
  });
}
