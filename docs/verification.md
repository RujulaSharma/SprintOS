# Implementation and verification record

## Phase 1 — Architecture and environment

Created npm workspaces with separate React/TypeScript frontend and Express/TypeScript backend. Added Vite API/WebSocket proxies, environment examples, shared commands, and a local PostgreSQL helper. Verified both API health and Vite return successful HTTP responses.

Test: `npm install`, `npm run db:generate`, `npm run db:local`, then `npm run dev` after migration/seed.

## Phase 2 — Relational schema and migrations

Implemented all 20 requested entity types in Prisma, plus database enums, composite keys, scoped indexes, timestamps, and foreign-key delete policies. Applied the initial checked-in SQL migration to PostgreSQL 17 and seeded six users, four projects, 32 tasks, and collaboration data.

Test: `npm run db:migrate`, `npm run db:seed`. Re-running seed leaves existing data untouched.

## Phase 3 — Authentication and authorization

Implemented registration, email verification/resend, login, recovery/reset, rotating refresh cookies, bearer access tokens, live membership/role checks, profile/password endpoints, and logout revocation. Password/reset/verification tokens are hashed at rest. Origin checks guard cookie-based endpoints.

Test: `npm test`; the account-lifecycle suite exercises the real database and password/token logic while capturing the mail adapter. Start `npm run mail:local` and use the app’s registration/recovery pages for actual local mail.

## Phase 4 — Dashboard and reusable interface

Implemented sidebar/navigation, cards, tables, charts, avatars, badges, selects, forms, dialogs with focus trapping, skeletons, errors, empty states, toasts, and responsive/dark styles. Dashboard statistics are computed by `/api/workspace/overview`. No fabricated dashboard values are returned when the server fails.

Test: `npm run build`. Sign in and compare dashboard totals with task/project API records. Browser visual acceptance could not be completed in this environment.

## Phase 5 — Projects and tasks

Implemented scoped CRUD, project membership/manager flags, lifecycle status, milestones, assignees, priority, due dates, estimates/actual hours, labels, checklists, and scoped task details/history. Personal tasks support server-side filters, search, sorting, and pagination. All-page resource loading prevents a large board/calendar from silently dropping later API pages.

Test: API suite verifies creation, persistence, field restrictions, filters/pagination, search, archive retention, and tenant isolation. Open Projects, create a project and task, then edit the task and reload.

## Phase 6 — Kanban and dependencies

Implemented five columns with dnd-kit pointer/keyboard sensors. Updates persist status and fractional position. Added blocking dependencies, self/cycle prevention, and completion checks. A PostgreSQL advisory lock serializes dependency creation per organization during cycle detection.

Test: API suite checks positions, statuses, cycle rejection, and blocked completion. Manual browser acceptance: move a task by drag handle, reload, and repeat with Space/arrow keys. The actual drag interaction was not browser-verified here.

## Phase 7 — Team and collaboration

Implemented teams/departments, member invitations, admin role changes, member lists, workload views, comments, `@Full Name` mentions, checklists, private downloads, and bounded file uploads with MIME/magic-byte checks.

Test: API suite verifies valid/invalid uploads, protected downloads, comments, checklists, labels, assignee isolation, and unauthorized role edits. Invitations require a working SMTP server.

## Phase 8 — Realtime and notifications

Implemented authenticated organization Socket.IO rooms and invalidation broadcasts after recorded mutations. Added assignment/mention notifications, inbox read states, and stored notification preferences.

Test: `node scripts/smoke.mjs` with API, seed data, local SMTP, and database running. The smoke test passed real SMTP delivery, verification, WebSocket connection/event delivery, organization-room isolation, and task persistence.

## Phase 9 — Calendar and reporting

Implemented monthly/weekly calendars, deadline/milestone entries, completion/distribution/workload charts, per-project progress, CSV exports with spreadsheet-formula escaping, and browser PDF generation.

Test: API suite verifies report data is calculated from stored tasks and CSV includes actual records. Manual acceptance: compare calendar dates to task detail, download both report formats, and change the calendar period.

## Phase 10 — Tests, security, optimization

Added Jest/Supertest database-backed integration tests and account-lifecycle coverage. Used bounded validation, Helmet, CORS/origin checks, rate limits, private files, bcrypt, live session/role checks, token hashing/expiry, safe React rendering, and structured logs with credential redaction. Lazy-loaded application routes and PDF/chart bundles.

Final run: 18 integration tests passed across two suites. Actual SMTP/WebSocket smoke passed, including socket revocation on password change. Frontend and backend production builds passed. npm audit reported zero vulnerabilities after jsPDF, Nodemailer, and Zod updates.

Test: `npm test`, `npm run build`, `npm audit --omit=dev`. Authentication middleware tests verify cross-organization read/write rejection and employee restrictions on the backend.

## Phase 11 — Containers, CI/CD, documentation

Added PostgreSQL/API/Nginx/Mailpit Compose services, persistent data/upload volumes, API startup migration, health checks, image builds, security headers, GH Actions checks, optional image publishing/deployment, README setup instructions, architecture/ER diagrams, and environment examples.

Test: `docker compose --env-file .env.example config --quiet` passed. Run `docker compose up --build -d` and seed on a machine with a running Docker engine. Container execution was not tested because the installed Docker CLI cannot reach a Docker engine. Remote deployment and GitHub workflows were configured as source but not executed.

## Verification limits

- In-app browser creation timed out while attaching its webview.
- Native browser inspection stopped because browser automation could not confidently identify the current URL; no further UI automation was attempted.
- Consequently there are no verified screenshots and no claim of completed browser/responsive/drag-and-drop/PDF-download visual QA.
- Docker Compose configuration validation is distinct from running the containers.
- Local PostgreSQL, API, SMTP, and WebSocket checks are real runtime checks and do not depend on Docker.
- The existing parent Git repository contains other work; this task did not stage, commit, reset, or edit unrelated files.
