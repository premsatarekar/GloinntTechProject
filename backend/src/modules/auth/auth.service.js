import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { appConfig } from '../../config/appConfig.js';
import { db } from '../../config/database.js';
import { AppError } from '../../utils/AppError.js';

// Compared when the email is unknown, so both cases take the same time.
const UNKNOWN_USER_HASH = bcrypt.hashSync('unknown-user', appConfig.passwordHashRounds);

export async function getProfile(userId) {
  const user = await db('users as u')
    .leftJoin('employees as e', 'e.id', 'u.employeeId')
    .where('u.id', userId)
    .first('u.id', 'u.email', 'u.role', 'u.employeeId', 'e.name', 'e.designation', 'e.dailyCapacityHours');
  return { ...user, name: user.name ?? 'Administrator' };
}

export async function login({ email, password }) {
  const user = await db('users').where({ email }).first();
  const passwordMatches = await bcrypt.compare(password, user?.passwordHash ?? UNKNOWN_USER_HASH);
  if (!user || !user.active || !passwordMatches) throw new AppError('INVALID_CREDENTIALS');

  const token = jwt.sign({ role: user.role }, env.jwtSecret, {
    subject: String(user.id),
    expiresIn: appConfig.tokenLifetime,
  });
  return { token, user: await getProfile(user.id) };
}
