import { AppError } from '../utils/AppError.js';

/**
 * Checks params, query and body with Zod before the controller runs.
 * The clean values are placed in req.valid.
 */
export const validate = (schemas) => (req, res, next) => {
  req.valid = {};
  const fields = [];

  for (const part of Object.keys(schemas)) {
    const result = schemas[part].safeParse(req[part] ?? {});
    if (result.success) {
      req.valid[part] = result.data;
    } else {
      fields.push(...result.error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })));
    }
  }

  if (fields.length > 0) throw new AppError('VALIDATION_ERROR', { fields });
  next();
};
