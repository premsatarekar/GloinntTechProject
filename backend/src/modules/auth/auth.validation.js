import { z } from 'zod';
import { email } from '../../utils/validators.js';

export const loginBody = z.object({ email, password: z.string().min(1, 'Enter your password').max(72) });
