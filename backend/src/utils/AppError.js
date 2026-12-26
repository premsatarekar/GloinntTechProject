import { ERRORS } from '../constants/errors.js';

// Usage: throw new AppError('NOT_FOUND')
export class AppError extends Error {
  constructor(code, details = null) {
    const [status, message] = ERRORS[code];
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}
