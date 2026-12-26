import { Router } from 'express';
import { requireAuth } from './middleware/auth.js';
import { allocationRoutes } from './modules/allocations/allocations.routes.js';
import { auditLogRoutes } from './modules/auditLogs/auditLogs.routes.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { departmentRoutes } from './modules/departments/departments.routes.js';
import { employeeRoutes } from './modules/employees/employees.routes.js';
import { leaveRoutes } from './modules/leaves/leaves.routes.js';
import { projectRoutes } from './modules/projects/projects.routes.js';
import { dashboardRoutes, reportRoutes } from './modules/reports/reports.routes.js';
import { timesheetRoutes } from './modules/timesheets/timesheets.routes.js';
import { userRoutes } from './modules/users/users.routes.js';

// The full list of API addresses. Everything after requireAuth needs a login.
export const apiRoutes = Router();

apiRoutes.use('/auth', authRoutes);
apiRoutes.use(requireAuth);
apiRoutes.use('/users', userRoutes);
apiRoutes.use('/departments', departmentRoutes);
apiRoutes.use('/employees', employeeRoutes);
apiRoutes.use('/projects', projectRoutes);
apiRoutes.use('/allocations', allocationRoutes);
apiRoutes.use('/leaves', leaveRoutes);
apiRoutes.use('/timesheets', timesheetRoutes);
apiRoutes.use('/reports', reportRoutes);
apiRoutes.use('/dashboard', dashboardRoutes);
apiRoutes.use('/audit-logs', auditLogRoutes);
