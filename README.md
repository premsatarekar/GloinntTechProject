# GloinntTech: workforce planning and timesheets

A web app for a consulting company: employees, projects, allocations, leave, weekly timesheets, approvals and reports.

- **Frontend:** React, React Query, Axios, Ant Design (JavaScript)
- **Backend:** Node.js, Express, Knex (JavaScript)
- **Database:** MySQL 8 or newer

## Start the project

You need [Node.js](https://nodejs.org) 22 or newer, and MySQL Server with MySQL Workbench.

**1. Install.** Open Terminal in this folder and run:

```bash
npm install
npm run setup
```

This installs everything and creates `backend/.env`.

**2. Add your MySQL password.** Open `backend/.env` and fill in this line. It is the password you use in Workbench.

```
DB_PASSWORD=your_mysql_password
```

If the password contains `#` or spaces, put it in quotes: `DB_PASSWORD="my#pass"`.

**3. Create the database.** In MySQL Workbench choose File > Open SQL Script, open `database/workforce_setup.sql`, and click the lightning bolt. It creates the database, all tables and sample data. It should end with "Database is ready".

> The script deletes an old `workforce_db` database first. Run it again whenever you want fresh sample data.

**4. Start.**

```bash
npm run dev
```

Open <http://localhost:5173>. From the next time on, only `npm run dev` is needed.

## Sample accounts

The password of every account is `Password@123`. These are test accounts only.

| Role | Email | Person |
|---|---|---|
| Admin | admin@example.com | |
| HR | hr@example.com | Sunita Pillai |
| Manager | manager1@example.com | Maya Rao (Atlas, Cedar, Ember) |
| Manager | manager2@example.com | Vikram Joshi (Beacon, Delta) |
| Employee | employee1@example.com to employee6@example.com | Asha, Rohan, Neha, Karan, Divya, Imran |

## A demo in five minutes

1. **Capacity conflict.** Sign in as HR, open Approvals, and approve Asha Verma's 20%. It is refused: 90% is used and only 10% is free.
2. **Two approvals, one place left.** Rohan Mehta is at 60% and has two 30% requests. Approve one, then the other. The second is refused.
3. **Leave conflict.** In the Leave tab, approve Asha's leave. It is refused because she has project work that day.
4. **Stale record.** Open Approvals as HR and as Admin in two browsers. Decide on the same request in both. The second one gets a message and fresh data.
5. **Timesheet.** Sign in as employee1, open the draft timesheet and type 5 hours on Beacon. The grid shows the limit. Fix it and submit.
6. **Rejected timesheet.** Sign in as employee4, open the rejected week, choose "Fix and resubmit".
7. **Costs.** Sign in as Admin and open Reports > Project costs. Ember is over budget.

## Tests

```bash
npm test
```

The tests use a separate database, `workforce_db_test`, which they create themselves. Your data is not touched. They cover every case in section 8 of the brief, including the simultaneous approvals.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the API (port 4000) and the website (port 5173) |
| `npm test` | Runs the API tests |
| `npm run db:migrate` | Creates or updates the tables without Workbench |
| `npm run db:seed` | Adds the sample data to an empty database |
| `npm run db:build-script --prefix backend` | Rebuilds `workforce_setup.sql` after a change in `database/` |

## Folders

```
database/
  workforce_setup.sql     Run this in Workbench (built from the two items below)
  migrations/             Table definitions
  seed.sql                Sample data
backend/src/
  config/                 .env values, database connection, fixed settings
  constants/              Statuses, and every error code with its message
  middleware/             Login check, input validation, the one error handler
  shared/                 Capacity engine, row locks, idempotency, audit history
  modules/<name>/         routes > controller > service, plus validation
frontend/src/
  api/                    Axios client, endpoints, one object per resource, cache rules
  hooks/                  useList, useOne, useChange
  utils/toast.jsx         All toasts and conflict messages
  components/  pages/  routes/
docs/
  ARCHITECTURE.md         How it works, and why
  postman_collection.json Import in Postman. Run a Login request first.
```

## If something goes wrong

| Message | Fix |
|---|---|
| Wrong MySQL user or password | Check `DB_USER` and `DB_PASSWORD` in `backend/.env`, then restart `npm run dev` |
| MySQL is not running | On a Mac: System Settings > MySQL > Start |
| The database does not exist yet | Do step 3 |
| Could not use port 4000 | Change `PORT` in `backend/.env`, and the same number in `frontend/vite.config.js` |
