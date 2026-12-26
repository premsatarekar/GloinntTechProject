# Architecture

## Differences from the brief

- **JavaScript instead of TypeScript**, as agreed for this project. Runtime checks are done with Zod on every request.
- **Knex** is the SQL query builder. The migrations are plain `.sql` files, so the same files build the Workbench script and the test database.

## Request flow

`routes` (role check, input validation) > `controller` (HTTP only) > `service` (rules and database) > `errorHandler` (all errors).
A service throws `new AppError('CODE')`. The status and message of each code are in `constants/errors.js`.

## Database relationships

- A department has many employees. An employee has at most one user account and many capacity history rows.
- A project has one manager (a user) and many allocations. An allocation joins one employee and one project.
- An employee has many leave requests and one timesheet per week. A timesheet has many time entries, one per project and day.
- An amended allocation points to the old one with `amendedFromId`.

Unique keys protect emails, one timesheet per employee and week, and one entry per timesheet, project and day. Check constraints protect capacity, percentages, date order, Mondays and quarter hours.

## Allocation algorithm

`shared/capacity.js` looks at **each working day** in the requested range.

1. Load the approved allocations and leave of the employee that overlap the range.
2. For each Monday to Friday, add up the percentages that cover that day.
3. Refuse when a day has approved leave, the same project already, or a total above 100%.

It works per day because two bookings in one range may never meet. In the worked example, project A ends on 15 January, so 50% from 18 January fits, although A + B + 50 is 140%.

An allocation ended on day D stores `effectiveEndDate = D - 1`. The original `endDate` stays. If nothing is left before D, it becomes CANCELLED.

## Concurrency

A check followed by a write is not safe when two people approve at once. Each approval therefore:

1. starts a transaction (`READ COMMITTED`);
2. locks rows with `SELECT ... FOR UPDATE`, always in the order project, employee, then the request or timesheet;
3. checks the version, the status and the capacity again;
4. writes the change and the audit row, then commits.

The **employee row** is the meeting point. Allocation approval, leave approval, timesheet changes and deactivation all lock it, so they run one after another for the same person. The project row does the same for project closing and new hours. The fixed order avoids deadlocks. If MySQL still reports one, the transaction runs again, up to 3 attempts.

**Versions:** each workflow record has a `version`. A request with an old one gets `409 VERSION_CONFLICT`. The website then loads the new data.

## Idempotency

Approve, amend and submit need an `Idempotency-Key` header. The key row is inserted first, in the same transaction as the change. A second identical request waits on the unique key, then gets the saved response. A different body with the same key gets 409. If the action fails, the key is rolled back too, so a retry is possible. This runs before the version check.

## Authorization

- The role is checked in the routes. Ownership is checked in the services, and lists are filtered in SQL.
- The user is loaded from the database on each request, so a disabled account stops at once.
- Hourly cost is only sent to Admin and HR, also inside history rows. Project budgets are only sent to Admin and managers.
- A manager sees only their own projects' hours on a shared timesheet. Admin must approve it when projects have different managers.
- Hiding buttons in the website is for convenience. The server decides.

## Money, hours and dates

- Money is `DECIMAL` with 2 decimals and travels as text (`"800.00"`). Costs are added in MySQL with full precision and rounded once at the end.
- Hours are `DECIMAL(4,2)` in steps of 0.25. Limits are compared as whole hundredths: 8 h x 60% = 480, so 4.75 h (475) fits and 5 h (500) does not.
- Dates are plain `YYYY-MM-DD`. "Today" is the date in **Asia/Kolkata**. Times are stored in UTC.
- On approval, the hourly cost is copied to each entry (`hourlyCostSnapshot`), so later changes never alter old amounts.
- A capacity change is stored in `capacity_history` from the next working day, so old reports stay the same.

## Indexes

| Index | Used for |
|---|---|
| `allocation_requests (employeeId, status, startDate, endDate)` | Capacity checks, schedule, utilization report |
| `leave_requests (employeeId, status, startDate, endDate)` | Leave checks and utilization report |
| `allocation_requests (projectId, status)` | Project page, closing a project |
| `allocation_requests (status, createdAt)` and the same on leave | Approval inbox |
| `time_entries (projectId, workDate)` | Project costs |
| `timesheets (status, weekStart)` | Timesheet inbox |
| `audit_logs` on entity, employee, project and date | Role-based history |

## Frontend

- React Query holds all server data. `api/queryKeys.js` lists what each change must refresh.
- `useList` keeps the old page visible while loading and cancels outdated searches.
- The designation in the employee list is an optimistic update with rollback. Approvals are never optimistic.
- Success and error toasts come from one place, `api/queryClient.js`.

## Error examples

```json
{ "success": false, "error": {
  "code": "CAPACITY_EXCEEDED",
  "message": "The employee does not have enough free capacity.",
  "details": { "conflicts": [
    { "date": "2027-01-11", "usedPercentage": 90, "remainingPercentage": 10, "requestedPercentage": 20 } ] } } }
```

```json
{ "success": false, "error": {
  "code": "VALIDATION_ERROR",
  "message": "Please check the highlighted fields.",
  "details": { "fields": [ { "field": "percentage", "message": "Use a whole number" } ] } } }
```

## Assumptions

- Deactivating an employee is the soft delete. It also turns off their login.
- "No self-approval" means you cannot decide on a request you made, or one about yourself. This also applies to leave.
- Leave must start today or later.
- A rejected timesheet also blocks closing its project, because the employee will correct it.
- When HR changes an allocation, the original requester stays as the requester and HR is the approver.
- In the utilization report, a manager sees total planned hours of the people on their projects, but submitted and approved hours of their own projects only.
- A capacity change is blocked by submitted timesheets and by current or future approved allocations. Drafts do not block it, because their dates are never after today.

## Known limits

- The login token is kept in `localStorage` and lasts 8 hours. There is no refresh token.
- There is no limit on login attempts yet.
- Old idempotency records are not cleaned up.
- The utilization report loads all employees at once, up to 366 days.
- Tests cover the API. The website has no automated tests.
- Optional items not built: Docker, CSV export, notifications, per-project timesheet approval, performance tests.

All mandatory features of the brief are built, except TypeScript.
