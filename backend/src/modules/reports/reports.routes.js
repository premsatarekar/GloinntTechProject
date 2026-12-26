import { Router } from 'express';
import { ROLES } from '../../constants/enums.js';
import { allowRoles } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { sendOk } from '../../utils/response.js';
import { getDashboard } from './dashboard.service.js';
import { getProjectCosts } from './projectCosts.service.js';
import { projectCostsQuery, utilizationQuery } from './reports.validation.js';
import { getUtilization } from './utilization.service.js';

export const reportRoutes = Router();
export const dashboardRoutes = Router();

reportRoutes.get('/utilization', validate({ query: utilizationQuery }), async (req, res) =>
  sendOk(res, await getUtilization(req.user, req.valid.query)));
reportRoutes.get('/project-costs', allowRoles(ROLES.ADMIN, ROLES.MANAGER), validate({ query: projectCostsQuery }), async (req, res) =>
  sendOk(res, await getProjectCosts(req.user, req.valid.query)));

dashboardRoutes.get('/summary', async (req, res) => sendOk(res, await getDashboard(req.user)));
