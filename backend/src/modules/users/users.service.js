import bcrypt from 'bcryptjs';
import { appConfig } from '../../config/appConfig.js';
import { db, withTransaction } from '../../config/database.js';
import { ENTITY, OPEN_PROJECT_STATUSES, ROLES } from '../../constants/enums.js';
import { audit } from '../../shared/audit.js';
import { lockRow } from '../../shared/locks.js';
import { AppError } from '../../utils/AppError.js';
import { likeText, paginate } from '../../utils/pagination.js';

// passwordHash is not in this list, so it can never be sent to the browser.
const COLUMNS = ['u.id', 'u.email', 'u.role', 'u.employeeId', 'e.name as employeeName', 'u.active', 'u.createdAt'];
const usersQuery = (connection = db) => connection('users as u').leftJoin('employees as e', 'e.id', 'u.employeeId');
const toUser = (row) => ({ ...row, active: Boolean(row.active) });
const auditFields = ({ email, role, employeeId, active }) => ({ email, role, employeeId, active: Boolean(active) });

export async function listUsers(filters) {
  const query = usersQuery();
  if (filters.search) {
    const text = likeText(filters.search);
    query.where((search) => search.where('u.email', 'like', text).orWhere('e.name', 'like', text));
  }
  if (filters.role) query.where('u.role', filters.role);
  if (filters.active !== undefined) query.where('u.active', filters.active);

  const { rows, meta } = await paginate(query, filters, {
    columns: COLUMNS,
    sortColumns: { email: 'u.email', role: 'u.role', createdAt: 'u.createdAt' },
    tieBreaker: 'u.id',
  });
  return { rows: rows.map(toUser), meta };
}

const getUser = async (id, connection) => toUser(await usersQuery(connection).where('u.id', id).first(COLUMNS));

async function requireActiveEmployee(trx, employeeId) {
  const employee = await trx('employees').where({ id: employeeId }).forUpdate().first();
  if (!employee) throw new AppError('INVALID_REFERENCE');
  if (!employee.active) throw new AppError('EMPLOYEE_INACTIVE');
}

export async function createUser(actor, { password, ...body }) {
  const passwordHash = await bcrypt.hash(password, appConfig.passwordHashRounds);
  return withTransaction(async (trx) => {
    if (body.employeeId) await requireActiveEmployee(trx, body.employeeId);
    const [id] = await trx('users').insert({ ...body, passwordHash });
    await audit.write(trx, {
      user: actor, entityType: ENTITY.USER, entityId: id, action: 'CREATE', after: auditFields({ ...body, active: true }),
    });
    return getUser(id, trx);
  });
}

export async function updateUser(actor, id, { password, ...changes }) {
  const passwordHash = password && (await bcrypt.hash(password, appConfig.passwordHashRounds));
  return withTransaction(async (trx) => {
    const user = await lockRow(trx, 'users', id);
    const stopsManaging = (changes.role && changes.role !== ROLES.MANAGER) || changes.active === false;

    if (actor.id === id && (changes.active === false || (changes.role && changes.role !== user.role))) {
      throw new AppError('CANNOT_CHANGE_SELF');
    }
    if (user.role === ROLES.MANAGER && stopsManaging) {
      const project = await trx('projects').where({ managerUserId: id }).whereIn('status', OPEN_PROJECT_STATUSES).first('id');
      if (project) throw new AppError('USER_MANAGES_PROJECTS');
    }
    const employeeId = changes.employeeId === undefined ? user.employeeId : changes.employeeId;
    if (employeeId && (changes.employeeId || changes.active)) await requireActiveEmployee(trx, employeeId);

    await trx('users').where({ id }).update({ ...changes, ...(passwordHash && { passwordHash }) });
    await audit.write(trx, {
      user: actor, entityType: ENTITY.USER, entityId: id, action: password ? 'UPDATE_WITH_PASSWORD' : 'UPDATE',
      before: auditFields(user), after: auditFields({ ...user, ...changes }),
    });
    return getUser(id, trx);
  });
}
