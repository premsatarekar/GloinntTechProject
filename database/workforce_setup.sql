-- =====================================================================
-- Workforce Planning & Timesheet Management: full database setup
-- MySQL Workbench: File > Open SQL Script > this file > click the lightning bolt.
--
-- WARNING: this deletes the old workforce_db database and creates it again.
-- Run it again any time you want to go back to fresh sample data.
--
-- Generated from database/migrations and database/seed.sql.
-- =====================================================================

DROP DATABASE IF EXISTS workforce_db;
CREATE DATABASE workforce_db CHARACTER SET utf8mb4;
USE workforce_db;

-- Precision used everywhere:
--   money  -> DECIMAL with 2 decimals (rupees and paise)
--   hours  -> DECIMAL(4,2), always a multiple of 0.25
--   dates  -> DATE (no time part), business timezone is Asia/Kolkata
--   times  -> TIMESTAMP (MySQL stores these in UTC)

CREATE TABLE departments (
  id        INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name      VARCHAR(100) NOT NULL,
  active    TINYINT(1)   NOT NULL DEFAULT 1,
  createdAt TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_departments_name (name)
);

CREATE TABLE employees (
  id                 INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name               VARCHAR(120)  NOT NULL,
  email              VARCHAR(190)  NOT NULL,
  departmentId       INT UNSIGNED  NOT NULL,
  designation        VARCHAR(120)  NOT NULL,
  dailyCapacityHours TINYINT UNSIGNED NOT NULL,
  hourlyCost         DECIMAL(10,2) NOT NULL,
  active             TINYINT(1)    NOT NULL DEFAULT 1,
  version            INT UNSIGNED  NOT NULL DEFAULT 1,
  deletedAt          TIMESTAMP     NULL,
  createdAt          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_employees_email (email),
  KEY idx_employees_department (departmentId, active),
  KEY idx_employees_name (name),
  CONSTRAINT fk_employees_department FOREIGN KEY (departmentId) REFERENCES departments (id),
  CONSTRAINT chk_employees_capacity CHECK (dailyCapacityHours BETWEEN 1 AND 8),
  CONSTRAINT chk_employees_cost CHECK (hourlyCost > 0)
);

CREATE TABLE users (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email        VARCHAR(190) NOT NULL,
  passwordHash VARCHAR(100) NOT NULL,
  role         ENUM('ADMIN','HR','MANAGER','EMPLOYEE') NOT NULL,
  employeeId   INT UNSIGNED NULL,
  active       TINYINT(1)   NOT NULL DEFAULT 1,
  createdAt    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_employee (employeeId),
  CONSTRAINT fk_users_employee FOREIGN KEY (employeeId) REFERENCES employees (id)
);

-- One row per capacity change, so old reports keep using the old capacity.
CREATE TABLE capacity_history (
  employeeId         INT UNSIGNED NOT NULL,
  effectiveFrom      DATE         NOT NULL,
  dailyCapacityHours TINYINT UNSIGNED NOT NULL,
  PRIMARY KEY (employeeId, effectiveFrom),
  CONSTRAINT fk_capacity_employee FOREIGN KEY (employeeId) REFERENCES employees (id),
  CONSTRAINT chk_capacity_hours CHECK (dailyCapacityHours BETWEEN 1 AND 8)
);

CREATE TABLE projects (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(150)  NOT NULL,
  managerUserId INT UNSIGNED  NOT NULL,
  startDate     DATE          NOT NULL,
  endDate       DATE          NOT NULL,
  budget        DECIMAL(14,2) NOT NULL,
  status        ENUM('PLANNED','ACTIVE','COMPLETED','CANCELLED') NOT NULL DEFAULT 'PLANNED',
  version       INT UNSIGNED  NOT NULL DEFAULT 1,
  createdAt     TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_projects_manager_status (managerUserId, status),
  KEY idx_projects_status (status),
  CONSTRAINT fk_projects_manager FOREIGN KEY (managerUserId) REFERENCES users (id),
  CONSTRAINT chk_projects_dates CHECK (endDate >= startDate),
  CONSTRAINT chk_projects_budget CHECK (budget > 0)
);

-- effectiveEndDate is the LAST day that still counts when an allocation is
-- ended early. The original endDate is never changed.
CREATE TABLE allocation_requests (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  employeeId       INT UNSIGNED NOT NULL,
  projectId        INT UNSIGNED NOT NULL,
  startDate        DATE         NOT NULL,
  endDate          DATE         NOT NULL,
  effectiveEndDate DATE         NULL,
  percentage       TINYINT UNSIGNED NOT NULL,
  status           ENUM('REQUESTED','APPROVED','REJECTED','CANCELLED') NOT NULL DEFAULT 'REQUESTED',
  requestedBy      INT UNSIGNED NOT NULL,
  decidedBy        INT UNSIGNED NULL,
  decisionAt       TIMESTAMP    NULL,
  reason           VARCHAR(500) NULL,
  amendedFromId    INT UNSIGNED NULL,
  version          INT UNSIGNED NOT NULL DEFAULT 1,
  createdAt        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_allocations_employee_status_dates (employeeId, status, startDate, endDate),
  KEY idx_allocations_project_status (projectId, status),
  KEY idx_allocations_status_created (status, createdAt),
  CONSTRAINT fk_allocations_employee FOREIGN KEY (employeeId) REFERENCES employees (id),
  CONSTRAINT fk_allocations_project FOREIGN KEY (projectId) REFERENCES projects (id),
  CONSTRAINT fk_allocations_requester FOREIGN KEY (requestedBy) REFERENCES users (id),
  CONSTRAINT fk_allocations_decider FOREIGN KEY (decidedBy) REFERENCES users (id),
  CONSTRAINT fk_allocations_amended FOREIGN KEY (amendedFromId) REFERENCES allocation_requests (id),
  CONSTRAINT chk_allocations_dates CHECK (endDate >= startDate),
  CONSTRAINT chk_allocations_effective CHECK (effectiveEndDate IS NULL OR effectiveEndDate BETWEEN startDate AND endDate),
  CONSTRAINT chk_allocations_percentage CHECK (percentage BETWEEN 1 AND 100)
);

CREATE TABLE leave_requests (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  employeeId     INT UNSIGNED NOT NULL,
  startDate      DATE         NOT NULL,
  endDate        DATE         NOT NULL,
  reason         VARCHAR(500) NULL,
  status         ENUM('REQUESTED','APPROVED','REJECTED','CANCELLED') NOT NULL DEFAULT 'REQUESTED',
  requestedBy    INT UNSIGNED NOT NULL,
  decidedBy      INT UNSIGNED NULL,
  decisionAt     TIMESTAMP    NULL,
  decisionReason VARCHAR(500) NULL,
  version        INT UNSIGNED NOT NULL DEFAULT 1,
  createdAt      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_leaves_employee_status_dates (employeeId, status, startDate, endDate),
  KEY idx_leaves_status_created (status, createdAt),
  CONSTRAINT fk_leaves_employee FOREIGN KEY (employeeId) REFERENCES employees (id),
  CONSTRAINT fk_leaves_requester FOREIGN KEY (requestedBy) REFERENCES users (id),
  CONSTRAINT fk_leaves_decider FOREIGN KEY (decidedBy) REFERENCES users (id),
  CONSTRAINT chk_leaves_dates CHECK (endDate >= startDate)
);

CREATE TABLE timesheets (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  employeeId      INT UNSIGNED NOT NULL,
  weekStart       DATE         NOT NULL,
  status          ENUM('DRAFT','SUBMITTED','APPROVED','REJECTED') NOT NULL DEFAULT 'DRAFT',
  submittedAt     TIMESTAMP    NULL,
  decidedBy       INT UNSIGNED NULL,
  decisionAt      TIMESTAMP    NULL,
  rejectionReason VARCHAR(500) NULL,
  version         INT UNSIGNED NOT NULL DEFAULT 1,
  createdAt       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_timesheets_employee_week (employeeId, weekStart),
  KEY idx_timesheets_status_week (status, weekStart),
  CONSTRAINT fk_timesheets_employee FOREIGN KEY (employeeId) REFERENCES employees (id),
  CONSTRAINT fk_timesheets_decider FOREIGN KEY (decidedBy) REFERENCES users (id),
  CONSTRAINT chk_timesheets_monday CHECK (WEEKDAY(weekStart) = 0)
);

CREATE TABLE time_entries (
  id                 INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  timesheetId        INT UNSIGNED  NOT NULL,
  projectId          INT UNSIGNED  NOT NULL,
  workDate           DATE          NOT NULL,
  hours              DECIMAL(4,2)  NOT NULL,
  hourlyCostSnapshot DECIMAL(10,2) NULL,
  UNIQUE KEY uq_entries_sheet_project_date (timesheetId, projectId, workDate),
  KEY idx_entries_project_date (projectId, workDate),
  KEY idx_entries_date (workDate),
  CONSTRAINT fk_entries_timesheet FOREIGN KEY (timesheetId) REFERENCES timesheets (id),
  CONSTRAINT fk_entries_project FOREIGN KEY (projectId) REFERENCES projects (id),
  CONSTRAINT chk_entries_hours CHECK (hours > 0 AND hours <= 8 AND MOD(hours * 100, 25) = 0)
);

-- employeeId and projectId only exist to show each role the right history.
CREATE TABLE audit_logs (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actorUserId INT UNSIGNED NOT NULL,
  entityType  VARCHAR(40)  NOT NULL,
  entityId    INT UNSIGNED NOT NULL,
  action      VARCHAR(40)  NOT NULL,
  beforeData  JSON         NULL,
  afterData   JSON         NULL,
  employeeId  INT UNSIGNED NULL,
  projectId   INT UNSIGNED NULL,
  createdAt   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_audit_entity (entityType, entityId),
  KEY idx_audit_employee (employeeId),
  KEY idx_audit_project (projectId),
  KEY idx_audit_created (createdAt),
  CONSTRAINT fk_audit_actor FOREIGN KEY (actorUserId) REFERENCES users (id)
);

-- The primary key makes two identical requests wait for each other.
CREATE TABLE idempotency_records (
  actorUserId    INT UNSIGNED NOT NULL,
  operation      VARCHAR(60)  NOT NULL,
  idempotencyKey VARCHAR(100) NOT NULL,
  requestHash    CHAR(64)     NOT NULL,
  responseStatus SMALLINT UNSIGNED NULL,
  responseBody   LONGTEXT     NULL,
  createdAt      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (actorUserId, operation, idempotencyKey),
  CONSTRAINT fk_idempotency_actor FOREIGN KEY (actorUserId) REFERENCES users (id)
);

CREATE TABLE schema_migrations (
  name      VARCHAR(190) PRIMARY KEY,
  appliedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO schema_migrations (name) VALUES ('001_create_tables.sql');

-- Sample data. Every date is worked out from today's date, so the demo always
-- looks current. All names and accounts are made up.
-- Password for every account: Password@123

SET @pw = '$2b$10$IdTh1kfscKbcZ.Mm62Z48uyoDXHd05QJJp/ZdluVX5u6aSteLWzA.';
SET @today = DATE(UTC_TIMESTAMP() + INTERVAL 330 MINUTE);
-- @w0 = Monday of this week
SET @w0 = @today - INTERVAL WEEKDAY(@today) DAY;
-- @ex = first day of the worked example (4 Jan 2027, or next Monday after that)
SET @ex = GREATEST(DATE('2027-01-04'), @w0 + INTERVAL 7 DAY);

INSERT INTO departments (id, name) VALUES
  (1, 'Engineering'), (2, 'Design'), (3, 'Data'), (4, 'People Operations');

INSERT INTO employees (id, name, email, departmentId, designation, dailyCapacityHours, hourlyCost, createdAt) VALUES
  (1,  'Asha Verma',     'asha.verma@example.com',     1, 'Senior Developer',   8, 800.00,  @w0 - INTERVAL 182 DAY),
  (2,  'Rohan Mehta',    'rohan.mehta@example.com',    1, 'Backend Developer',  8, 750.00,  @w0 - INTERVAL 182 DAY),
  (3,  'Neha Kulkarni',  'neha.kulkarni@example.com',  3, 'Data Analyst',       8, 900.00,  @w0 - INTERVAL 182 DAY),
  (4,  'Karan Shah',     'karan.shah@example.com',     2, 'UI Designer',        6, 600.00,  @w0 - INTERVAL 182 DAY),
  (5,  'Divya Nair',     'divya.nair@example.com',     3, 'Data Engineer',      8, 1000.00, @w0 - INTERVAL 182 DAY),
  (6,  'Imran Sheikh',   'imran.sheikh@example.com',   1, 'QA Engineer',        8, 650.00,  @w0 - INTERVAL 182 DAY),
  (7,  'Maya Rao',       'maya.rao@example.com',       1, 'Delivery Manager',   8, 1500.00, @w0 - INTERVAL 182 DAY),
  (8,  'Vikram Joshi',   'vikram.joshi@example.com',   3, 'Delivery Manager',   8, 1400.00, @w0 - INTERVAL 182 DAY),
  (9,  'Sunita Pillai',  'sunita.pillai@example.com',  4, 'HR Lead',            8, 950.00,  @w0 - INTERVAL 182 DAY),
  (10, 'Farah Khan',     'farah.khan@example.com',     2, 'UX Researcher',      8, 700.00,  @w0 - INTERVAL 182 DAY),
  (11, 'Gaurav Patil',   'gaurav.patil@example.com',   1, 'Frontend Developer', 8, 720.00,  @w0 - INTERVAL 182 DAY),
  (12, 'Isha Desai',     'isha.desai@example.com',     2, 'Visual Designer',    7, 640.00,  @w0 - INTERVAL 182 DAY),
  (13, 'Nikhil Jain',    'nikhil.jain@example.com',    1, 'DevOps Engineer',    8, 980.00,  @w0 - INTERVAL 182 DAY),
  (14, 'Pooja Iyer',     'pooja.iyer@example.com',     3, 'BI Developer',       8, 820.00,  @w0 - INTERVAL 182 DAY);

INSERT INTO capacity_history (employeeId, effectiveFrom, dailyCapacityHours)
SELECT id, @w0 - INTERVAL 182 DAY, dailyCapacityHours FROM employees;

INSERT INTO users (id, email, passwordHash, role, employeeId) VALUES
  (1, 'admin@example.com',     @pw, 'ADMIN',    NULL),
  (2, 'hr@example.com',        @pw, 'HR',       9),
  (3, 'manager1@example.com',  @pw, 'MANAGER',  7),
  (4, 'manager2@example.com',  @pw, 'MANAGER',  8),
  (5, 'employee1@example.com', @pw, 'EMPLOYEE', 1),
  (6, 'employee2@example.com', @pw, 'EMPLOYEE', 2),
  (7, 'employee3@example.com', @pw, 'EMPLOYEE', 3),
  (8, 'employee4@example.com', @pw, 'EMPLOYEE', 4),
  (9, 'employee5@example.com', @pw, 'EMPLOYEE', 5),
  (10,'employee6@example.com', @pw, 'EMPLOYEE', 6);

INSERT INTO projects (id, name, managerUserId, startDate, endDate, budget, status) VALUES
  (1, 'Atlas Mobile Banking',  3, @w0 - INTERVAL 56 DAY,  @ex + INTERVAL 116 DAY, 1500000.00, 'ACTIVE'),
  (2, 'Beacon Data Platform',  4, @w0 - INTERVAL 56 DAY,  @ex + INTERVAL 144 DAY, 2200000.00, 'ACTIVE'),
  (3, 'Cedar Website Refresh', 3, @ex,                    @ex + INTERVAL 88 DAY,  600000.00,  'PLANNED'),
  (4, 'Delta Payroll Rollout', 4, @w0 - INTERVAL 140 DAY, @w0 - INTERVAL 45 DAY,  400000.00,  'COMPLETED'),
  (5, 'Ember Support Desk',    3, @w0 - INTERVAL 56 DAY,  @ex + INTERVAL 60 DAY,  60000.00,   'ACTIVE');

INSERT INTO allocation_requests
  (id, employeeId, projectId, startDate, endDate, effectiveEndDate, percentage, status, requestedBy, decidedBy, decisionAt, reason) VALUES
  -- Work already done, used by the sample timesheets
  (1,  1, 1, @w0 - INTERVAL 28 DAY, @w0 + INTERVAL 4 DAY,  NULL, 60,  'APPROVED', 3, 2, @w0 - INTERVAL 30 DAY, NULL),
  (2,  1, 2, @w0 - INTERVAL 28 DAY, @w0 + INTERVAL 4 DAY,  NULL, 30,  'APPROVED', 4, 2, @w0 - INTERVAL 30 DAY, NULL),
  -- The worked example: Asha has Atlas 60% and Beacon 30%
  (3,  1, 1, @ex,                   @ex + INTERVAL 11 DAY, NULL, 60,  'APPROVED', 3, 2, @w0 - INTERVAL 3 DAY,  NULL),
  (4,  1, 2, @ex + INTERVAL 7 DAY,  @ex + INTERVAL 18 DAY, NULL, 30,  'APPROVED', 4, 2, @w0 - INTERVAL 3 DAY,  NULL),
  (5,  2, 1, @w0 - INTERVAL 28 DAY, @ex + INTERVAL 25 DAY, NULL, 60,  'APPROVED', 3, 2, @w0 - INTERVAL 30 DAY, NULL),
  (6,  3, 2, @w0 - INTERVAL 28 DAY, @ex + INTERVAL 39 DAY, NULL, 100, 'APPROVED', 4, 2, @w0 - INTERVAL 30 DAY, NULL),
  (7,  4, 1, @w0 - INTERVAL 28 DAY, @ex + INTERVAL 25 DAY, NULL, 50,  'APPROVED', 3, 2, @w0 - INTERVAL 30 DAY, NULL),
  (8,  5, 5, @w0 - INTERVAL 28 DAY, @ex + INTERVAL 11 DAY, @w0 - INTERVAL 10 DAY, 100, 'APPROVED', 3, 2, @w0 - INTERVAL 30 DAY, 'Support backlog cleared early'),
  (9,  6, 4, @w0 - INTERVAL 70 DAY, @w0 - INTERVAL 52 DAY, NULL, 100, 'APPROVED', 4, 2, @w0 - INTERVAL 75 DAY, NULL),
  (10, 11,2, @w0 - INTERVAL 14 DAY, @ex + INTERVAL 39 DAY, NULL, 80,  'APPROVED', 4, 2, @w0 - INTERVAL 16 DAY, NULL),
  (11, 13,1, @w0 - INTERVAL 14 DAY, @ex + INTERVAL 53 DAY, NULL, 50,  'APPROVED', 3, 2, @w0 - INTERVAL 16 DAY, NULL),
  -- Waiting for approval
  (12, 1, 3, @ex + INTERVAL 7 DAY,  @ex + INTERVAL 9 DAY,  NULL, 20,  'REQUESTED', 3, NULL, NULL, NULL), -- fails: only 10% is free
  (13, 2, 2, @ex,                   @ex + INTERVAL 4 DAY,  NULL, 30,  'REQUESTED', 4, NULL, NULL, NULL), -- approve only one of these two
  (14, 2, 3, @ex,                   @ex + INTERVAL 4 DAY,  NULL, 30,  'REQUESTED', 3, NULL, NULL, NULL),
  (15, 5, 2, @ex,                   @ex + INTERVAL 11 DAY, NULL, 50,  'REQUESTED', 4, NULL, NULL, NULL), -- clashes with Divya's leave
  (16, 10,3, @ex + INTERVAL 7 DAY,  @ex + INTERVAL 32 DAY, NULL, 40,  'REQUESTED', 3, NULL, NULL, NULL);

INSERT INTO leave_requests (id, employeeId, startDate, endDate, reason, status, requestedBy, decidedBy, decisionAt) VALUES
  (1, 5, @ex + INTERVAL 1 DAY,  @ex + INTERVAL 2 DAY,  'Family function',     'REQUESTED', 9,  NULL, NULL),
  (2, 6, @ex + INTERVAL 14 DAY, @ex + INTERVAL 18 DAY, 'Trip to home town',   'APPROVED',  10, 2, @w0 - INTERVAL 2 DAY),
  (3, 1, @ex + INTERVAL 7 DAY,  @ex + INTERVAL 7 DAY,  'Personal work',       'REQUESTED', 5,  NULL, NULL), -- fails: approved project work that day
  (4, 14,@ex + INTERVAL 3 DAY,  @ex + INTERVAL 4 DAY,  'Medical appointment', 'REQUESTED', 1,  NULL, NULL);

INSERT INTO timesheets (id, employeeId, weekStart, status, submittedAt, decidedBy, decisionAt, rejectionReason) VALUES
  (1, 1, @w0 - INTERVAL 21 DAY, 'APPROVED',  @w0 - INTERVAL 17 DAY, 1, @w0 - INTERVAL 14 DAY, NULL),
  (2, 1, @w0 - INTERVAL 14 DAY, 'APPROVED',  @w0 - INTERVAL 10 DAY, 1, @w0 - INTERVAL 7 DAY,  NULL),
  (3, 1, @w0 - INTERVAL 7 DAY,  'SUBMITTED', @w0 - INTERVAL 3 DAY,  NULL, NULL, NULL),
  (4, 1, @w0,                   'DRAFT',     NULL, NULL, NULL, NULL),
  (5, 2, @w0 - INTERVAL 14 DAY, 'APPROVED',  @w0 - INTERVAL 10 DAY, 3, @w0 - INTERVAL 7 DAY,  NULL),
  (6, 2, @w0 - INTERVAL 7 DAY,  'SUBMITTED', @w0 - INTERVAL 3 DAY,  NULL, NULL, NULL),
  (7, 3, @w0 - INTERVAL 14 DAY, 'APPROVED',  @w0 - INTERVAL 10 DAY, 4, @w0 - INTERVAL 7 DAY,  NULL),
  (8, 3, @w0 - INTERVAL 7 DAY,  'SUBMITTED', @w0 - INTERVAL 3 DAY,  NULL, NULL, NULL),
  (9, 4, @w0 - INTERVAL 7 DAY,  'REJECTED',  @w0 - INTERVAL 3 DAY,  3, @w0 - INTERVAL 2 DAY, 'Please add the hours for Friday'),
  (10,5, @w0 - INTERVAL 21 DAY, 'APPROVED',  @w0 - INTERVAL 17 DAY, 3, @w0 - INTERVAL 14 DAY, NULL),
  (11,5, @w0 - INTERVAL 14 DAY, 'APPROVED',  @w0 - INTERVAL 10 DAY, 3, @w0 - INTERVAL 7 DAY,  NULL),
  (12,6, @w0 - INTERVAL 70 DAY, 'APPROVED',  @w0 - INTERVAL 66 DAY, 4, @w0 - INTERVAL 63 DAY, NULL);

-- One row per (timesheet, project, hours per day); joined with Monday-Friday below.
INSERT INTO time_entries (timesheetId, projectId, workDate, hours, hourlyCostSnapshot)
SELECT plan.timesheetId, plan.projectId, t.weekStart + INTERVAL day.n DAY, plan.hours,
       IF(t.status = 'APPROVED', e.hourlyCost, NULL)
FROM (
  SELECT 1 AS timesheetId, 1 AS projectId, 4.75 AS hours, 5 AS days
  UNION ALL SELECT 1, 2, 2.25, 5
  UNION ALL SELECT 2, 1, 4.50, 5
  UNION ALL SELECT 2, 2, 2.00, 5
  UNION ALL SELECT 3, 1, 4.75, 5
  UNION ALL SELECT 3, 2, 2.25, 5
  UNION ALL SELECT 4, 1, 4.50, 1
  UNION ALL SELECT 5, 1, 4.75, 5
  UNION ALL SELECT 6, 1, 4.50, 5
  UNION ALL SELECT 7, 2, 8.00, 5
  UNION ALL SELECT 8, 2, 7.50, 5
  UNION ALL SELECT 9, 1, 3.00, 4
  UNION ALL SELECT 10, 5, 8.00, 5
  UNION ALL SELECT 11, 5, 6.00, 5
  UNION ALL SELECT 12, 4, 8.00, 5
) AS plan
JOIN (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4) AS day ON day.n < plan.days
JOIN timesheets t ON t.id = plan.timesheetId
JOIN employees e ON e.id = t.employeeId;

INSERT INTO audit_logs (actorUserId, entityType, entityId, action, beforeData, afterData, employeeId, projectId, createdAt)
SELECT decidedBy, 'ALLOCATION', id, 'APPROVE', JSON_OBJECT('status', 'REQUESTED'), JSON_OBJECT('status', 'APPROVED'), employeeId, projectId, decisionAt
FROM allocation_requests WHERE status = 'APPROVED';

INSERT INTO audit_logs (actorUserId, entityType, entityId, action, beforeData, afterData, employeeId, createdAt)
SELECT decidedBy, 'LEAVE', id, 'APPROVE', JSON_OBJECT('status', 'REQUESTED'), JSON_OBJECT('status', 'APPROVED'), employeeId, decisionAt
FROM leave_requests WHERE status = 'APPROVED';

INSERT INTO audit_logs (actorUserId, entityType, entityId, action, beforeData, afterData, employeeId, createdAt)
SELECT decidedBy, 'TIMESHEET', id, IF(status = 'APPROVED', 'APPROVE', 'REJECT'), JSON_OBJECT('status', 'SUBMITTED'), JSON_OBJECT('status', status), employeeId, decisionAt
FROM timesheets WHERE decidedBy IS NOT NULL;

SELECT 'Database is ready' AS result,
       (SELECT COUNT(*) FROM users) AS users,
       (SELECT COUNT(*) FROM employees) AS employees,
       (SELECT COUNT(*) FROM projects) AS projects;
