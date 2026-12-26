import {
  ApartmentOutlined, AuditOutlined, BarChartOutlined, CalendarOutlined, CheckSquareOutlined, ClockCircleOutlined,
  DashboardOutlined, FolderOpenOutlined, HistoryOutlined, PieChartOutlined, SafetyOutlined, TeamOutlined,
} from '@ant-design/icons';
import { ROLES } from '../constants/enums';
import { AllocationsPage } from '../pages/AllocationsPage';
import { ApprovalsPage } from '../pages/ApprovalsPage';
import { AuditPage } from '../pages/AuditPage';
import { DashboardPage } from '../pages/DashboardPage';
import { DepartmentsPage } from '../pages/DepartmentsPage';
import { EmployeesPage } from '../pages/EmployeesPage';
import { LeavesPage } from '../pages/LeavesPage';
import { ProjectDetailPage } from '../pages/ProjectDetailPage';
import { ProjectsPage } from '../pages/ProjectsPage';
import { ReportsPage } from '../pages/ReportsPage';
import { SchedulePage } from '../pages/SchedulePage';
import { TimesheetDetailPage } from '../pages/TimesheetDetailPage';
import { TimesheetsPage } from '../pages/TimesheetsPage';
import { UsersPage } from '../pages/UsersPage';

const { ADMIN, HR, MANAGER, EMPLOYEE } = ROLES;
const everyone = [ADMIN, HR, MANAGER, EMPLOYEE];

// One list for the menu and the routes. Pages without a label are not in the menu.
export const PAGES = [
  { path: '/', label: 'Dashboard', icon: <DashboardOutlined />, roles: everyone, element: <DashboardPage /> },
  { path: '/approvals', label: 'Approvals', icon: <CheckSquareOutlined />, roles: [ADMIN, HR, MANAGER], element: <ApprovalsPage /> },
  { path: '/timesheets', label: 'Timesheets', icon: <ClockCircleOutlined />, roles: [ADMIN, MANAGER, EMPLOYEE], element: <TimesheetsPage /> },
  { path: '/timesheets/:id', roles: [ADMIN, MANAGER, EMPLOYEE], element: <TimesheetDetailPage /> },
  { path: '/leaves', label: 'Leave', icon: <CalendarOutlined />, roles: everyone, element: <LeavesPage /> },
  { path: '/projects', label: 'Projects', icon: <FolderOpenOutlined />, roles: everyone, element: <ProjectsPage /> },
  { path: '/projects/:id', roles: everyone, element: <ProjectDetailPage /> },
  { path: '/allocations', label: 'Allocations', icon: <PieChartOutlined />, roles: everyone, element: <AllocationsPage /> },
  { path: '/schedule', label: 'Schedule', icon: <BarChartOutlined rotate={90} />, roles: everyone, element: <SchedulePage /> },
  { path: '/employees', label: 'Employees', icon: <TeamOutlined />, roles: [ADMIN, HR, MANAGER], element: <EmployeesPage /> },
  { path: '/departments', label: 'Departments', icon: <ApartmentOutlined />, roles: [ADMIN, HR], element: <DepartmentsPage /> },
  { path: '/users', label: 'Users', icon: <SafetyOutlined />, roles: [ADMIN], element: <UsersPage /> },
  { path: '/reports', label: 'Reports', icon: <AuditOutlined />, roles: everyone, element: <ReportsPage /> },
  { path: '/audit', label: 'History', icon: <HistoryOutlined />, roles: everyone, element: <AuditPage /> },
];
