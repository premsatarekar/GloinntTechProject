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
