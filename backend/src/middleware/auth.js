import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { db } from '../config/database.js';
import { AppError } from '../utils/AppError.js';

/** Checks the token and loads the user, so a disabled account stops working at once. */
export async function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) throw new AppError('UNAUTHENTICATED');

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw new AppError('SESSION_EXPIRED');
  }

  const user = await db('users').where({ id: payload.sub, active: 1 }).first('id', 'email', 'role', 'employeeId');
  if (!user) throw new AppError('SESSION_EXPIRED');

  req.user = user;
  next();
}

export const allowRoles = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) throw new AppError('FORBIDDEN');
  next();
};
