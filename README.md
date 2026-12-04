# SprintOS

**Enterprise project, sprint, and team operations workspace built with React, TypeScript, Express, Prisma, and PostgreSQL.**

SprintOS (`@taskflow/*` workspace) unifies multi-tenant project management, five-column Kanban boards with dependency cycle protection, real-time Socket.IO workspace synchronization, team workload planning, calendars, and analytics reporting inside a single full-stack TypeScript monorepo.

---

## Table of Contents

- [Overview](#overview)
- [Core Capabilities](#core-capabilities)
- [Role & Permissions Matrix](#role--permissions-matrix)
- [Tech Stack](#tech-stack)
- [System Architecture](#system-architecture)
- [Database Schema](#database-schema)
- [Repository Structure](#repository-structure)
- [Local Development Setup](#local-development-setup)
- [Docker & Production Deployment](#docker--production-deployment)
- [Environment Variables](#environment-variables)
- [API Reference & Examples](#api-reference--examples)
- [Testing & Verification](#testing--verification)
- [CI/CD Workflows](#cicd-workflows)
- [Architectural Notes & Roadmap](#architectural-notes--roadmap)

---

## Overview

SprintOS is backed by a real PostgreSQL 17 database and a modular Express REST + Socket.IO backend. Dashboard KPIs, six-month velocity trends, team workload capacities, Kanban ordering, notifications, and audit trails are computed dynamically from persisted records—no browser-side mock data or static fixtures.

> **Naming Note:** This repository is maintained as **SprintOS** (`RujulaSharma/SprintOS`), while internal npm workspace packages (`@taskflow/frontend`, `@taskflow/backend`), default database/container names (`taskflow`), and starter application branding use the `TaskFlow` identifier. All setup commands, URLs, and environment variables below match the codebase directly.

---

## Core Capabilities

### Authentication & Multi-Tenant Security

- **Full Account Lifecycle:** Registration provisions a new organization and `ADMIN` membership, then emails a six-digit verification code. Codes expire in 10 minutes, allow five attempts, and can be resent after 60 seconds. Verification opens the workspace automatically. Password recovery uses a separate reset link.
- **Hardened Sessions:** `bcryptjs` password hashing (cost 12), short-lived 15-minute JWT bearer access tokens stored in memory, and 7-day rotating `HttpOnly` (`SameSite=Strict`) refresh cookies scoped to `/api/auth`.
- **Live Authorization & Revocation:** Every API request and WebSocket handshake verifies live session presence (`RefreshToken`) and active organization membership/role in PostgreSQL. Logout and password changes immediately revoke active sessions and connected sockets.
- **Defense in Depth:** Strict origin checks on cookie-authenticated endpoints, Helmet security headers, tiered rate limiting (`600 req/min` on `/api`, `60 req/15min` on `/api/auth`), and automatic credential redaction in Pino HTTP logs.

### Project & Task Execution

- **Project Lifecycle Management:** Create, edit, archive, restore, and delete projects with custom keys (`^[A-Z]{2,8}$`), color accents, target dates, project managers/members, and project milestones.
- **Five-Column Kanban Board:** Drag-and-drop powered by `@dnd-kit` supporting both pointer dragging and accessible keyboard movement (`Space` to pick up/drop, arrow keys to move) across `BACKLOG`, `TODO`, `IN_PROGRESS`, `IN_REVIEW`, and `COMPLETED` with fractional position persistence.
- **Dependency Graph Protection:** Create and remove blocking task dependencies with cycle detection serialized per organization via PostgreSQL transaction advisory locks (`pg_advisory_xact_lock`). Tasks with unfinished blockers cannot be marked `COMPLETED`.
- **Rich Task Workspace:** Estimates vs. actual hours, priorities (`LOW`, `MEDIUM`, `HIGH`, `URGENT`), color-coded organization labels, checklists/subtasks, threaded comments with `@Full Name` mentions, activity history, and bounded file attachments (PNG, JPEG, PDF, TXT, CSV up to 5 MB with magic-byte validation).

### Collaboration, Planning & Reporting

- **Overview & Workload Analytics:** Real-time computed workspace totals, completion rates, six-month creation vs. completion trends, status distribution charts, active team capacity/workload breakdowns, and recent activity feeds.
- **Team & Admin Controls:** Department/team creation, email invitations (30-minute expiry), member role assignment, organization settings, and paginated audit logs.
- **Calendar & Global Search:** Monthly and weekly calendar views highlighting task due dates, overdue work, and project milestones, plus global command search (`Ctrl+K` / `Cmd+K`) across tasks, projects, and members.
- **Real-Time Sync & Exports:** Organization-scoped Socket.IO rooms broadcast invalidation updates across clients; analytics support CSV exports (with spreadsheet formula-injection escaping) and client-side PDF generation via `jsPDF`.
- **Responsive Design System:** Collapsible sidebar, mobile drawer navigation, focus-trapped modals, skeleton loaders, toast feedback, and persisted light/dark appearance preferences.

---

## Role & Permissions Matrix

Organization access is strictly tenant-isolated: the server derives `organizationId` from the signed JWT and verifies live membership on every request.

| Capability                                                                 | Admin | Manager | Employee |
| :------------------------------------------------------------------------- | :---: | :-----: | :------: |
| Organization settings & audit log access                                   |  Yes  |    —    |    —     |
| Create teams & change member roles                                         |  Yes  |    —    |    —     |
| Invite members with elevated roles                                         |  Yes  |    —    |    —     |
| Create, edit, archive, and delete projects                                 |  Yes  |   Yes   |    —     |
| Create/delete tasks, milestones, dependencies & labels                     |  Yes  |   Yes   |    —     |
| Assign tasks & manage project membership                                   |  Yes  |   Yes   |    —     |
| Update status, board position, actual hours & checklists on assigned tasks |  Yes  |   Yes   |   Yes    |
| Read workspace data, comment, `@mention`, and upload/download attachments  |  Yes  |   Yes   |   Yes    |

_Note: Admins cannot demote themselves, and project visibility is organization-wide across members of the same tenant._

---

## Tech Stack

| Layer                 | Technologies                                                                                                                                                              |
| :-------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Frontend**          | React 19, TypeScript 5.7, Vite 6, Tailwind CSS 4, React Router 7, Lucide Icons, Recharts, dnd-kit, Socket.IO Client, jsPDF                                                |
| **Backend**           | Node.js 22+, Express 4, TypeScript 5.7, Prisma 6, PostgreSQL 17, Zod 4, JWT, bcryptjs, Socket.IO 4, Multer 2, Nodemailer 10, Helmet, Pino, express-rate-limit, Swagger UI |
| **Testing & Tooling** | Jest 29, ts-jest, Supertest, Prettier 3, `embedded-postgres` (local DB), `smtp-server` (local dev inbox)                                                                  |
| **Infrastructure**    | Docker, Docker Compose, Nginx Alpine reverse proxy, Mailpit, GitHub Actions                                                                                               |

---

## System Architecture

```mermaid
flowchart LR
  Browser[React / TypeScript SPA] -->|Bearer REST + Cookies| Proxy[Vite Dev Proxy / Nginx]
  Browser <-->|Organization-Scoped WebSockets| WS[Socket.IO Server]
  Proxy --> API[Express API]
  API --> Auth[JWT, Session & Role Middleware]
  Auth --> Routes[Zod-Validated Modular Routes]
  Routes --> Services[Scope, Audit, Mail & Realtime Services]
  Routes --> Prisma[Prisma ORM]
  Services --> Prisma
  Prisma --> PG[(PostgreSQL 17)]
  Services --> SMTP[SMTP Provider / Local Dev Inbox]
  API --> Files[Private Upload Volume]
  Services --> WS
```

---

## Database Schema

Defined in [`backend/prisma/schema.prisma`](backend/prisma/schema.prisma) with UUID primary keys, composite join keys, database enums (`TaskStatus`, `Priority`), scoped indexes, and cascade/set-null delete policies.

```mermaid
erDiagram
  User ||--o{ OrganizationMember : joins
  Organization ||--o{ OrganizationMember : contains
  Role ||--o{ OrganizationMember : authorizes
  Organization ||--o{ Team : contains
  Team ||--o{ TeamMember : contains
  User ||--o{ TeamMember : joins
  Organization ||--o{ Project : owns
  Project ||--o{ ProjectMember : contains
  User ||--o{ ProjectMember : joins
  Project ||--o{ Task : contains
  User o|--o{ Task : assigned
  Task ||--o{ Subtask : contains
  Task ||--o{ TaskDependency : requires
  Task ||--o{ TaskDependency : blocks
  Task ||--o{ Comment : discussion
  User ||--o{ Comment : writes
  Task ||--o{ Attachment : contains
  User ||--o{ Attachment : uploads
  Project ||--o{ Milestone : plans
  Organization ||--o{ Label : defines
  Task ||--o{ TaskLabel : tagged
  Label ||--o{ TaskLabel : applied
  Organization ||--o{ Notification : scopes
  User ||--o{ Notification : receives
  Organization ||--o{ ActivityLog : scopes
  User ||--o{ ActivityLog : creates
  User ||--o{ RefreshToken : authenticates
```

---

## Repository Structure

```text
.
├── .github/workflows/          # CI verification and container publish/deploy workflows
├── backend/
│   ├── prisma/
│   │   ├── migrations/         # Checked-in SQL migration history
│   │   ├── schema.prisma       # 20-model relational schema + enums
│   │   └── seed.ts             # Idempotent demo organization seed script
│   ├── src/
│   │   ├── lib/                # Prisma singleton & centralized error handler
│   │   ├── middleware/         # JWT verification, session check & RBAC guards
│   │   ├── routes/             # auth, projects, tasks & workspace controllers
│   │   ├── services/           # Activity/realtime, SMTP mailer & task scope helpers
│   │   ├── app.ts              # Express app, Helmet, CORS, rate limits & Swagger
│   │   ├── index.ts            # HTTP + Socket.IO server lifecycle
│   │   └── openapi.ts          # OpenAPI 3.0.3 specification
│   ├── tests/                  # Database-backed API & account lifecycle suites
│   ├── .env.example            # Backend local environment template
│   └── Dockerfile              # Multi-step Node 22 production API image
├── frontend/
│   ├── src/
│   │   ├── components/         # Reusable UI primitives, charts & task modal forms
│   │   ├── lib/                # Fetch wrapper with silent refresh & downloads
│   │   ├── pages/              # Auth, Dashboard, Projects, Board, Team, Calendar, Analytics, Admin, etc.
│   │   ├── App.tsx             # Route definitions, lazy loading & workspace shell
│   │   ├── context.tsx         # Auth state, data hooks, Socket.IO & toast provider
│   │   ├── styles.css          # Responsive light/dark theme design system
│   │   └── types.ts            # Shared frontend TypeScript models
│   ├── Dockerfile              # Multi-stage Vite build -> Nginx Alpine runtime
│   └── nginx.conf              # Security headers, SPA fallback, API & WS proxy
├── scripts/
│   ├── local-db.mjs            # Embedded PostgreSQL 17 launcher + .env generator
│   ├── local-mail.mjs          # Local SMTP capture server + web inbox UI
│   └── smoke.mjs               # Live HTTP, SMTP, and Socket.IO isolation E2E check
├── docs/
│   └── verification.md         # Phase-by-phase engineering verification record
├── compose.yaml                # Full local Docker stack (Postgres, API, Nginx, Mailpit)
├── compose.production.yaml     # GHCR image overrides for production hosts
├── .env.example                # Root Docker Compose environment template
└── package.json                # Workspace scripts & shared dev dependencies
```

---

## Local Development Setup

**Prerequisites:** Node.js `22` or `24` and `npm`. Docker is optional for local development.

### Option A: Zero-Dependency Local Setup (Embedded PostgreSQL + Local Mail)

1. **Install dependencies and generate the Prisma client:**

   ```sh
   npm install
   npm run db:generate
   ```

2. **Start the embedded PostgreSQL 17 server** (runs on port `5433`, stores data in `.local/postgres/`, and auto-generates `backend/.env` with secure random credentials on first run):

   ```sh
   npm run db:local
   ```

3. **In a second terminal, apply migrations, seed demo data, and start the dev servers:**

   ```sh
   npm run db:migrate
   npm run db:seed
   npm run dev
   ```

4. **Optional — start the local development email inbox** (captures verification, invitation, and password reset emails locally in memory):

   ```sh
   npm run mail:local
   ```

> **Shortcut:** After initial migration and seeding, run `npm run start:local` to start PostgreSQL, the local mail inbox, the Express API, and the Vite frontend together in a single terminal (stop any individually running processes first to avoid port conflicts).

#### Local Service URLs

| Service               | URL                                                                  |
| :-------------------- | :------------------------------------------------------------------- |
| **Web Application**   | [http://localhost:5173](http://localhost:5173)                       |
| **Landing Page**      | [http://localhost:5173/welcome](http://localhost:5173/welcome)       |
| **API Health Check**  | [http://localhost:4000/api/health](http://localhost:4000/api/health) |
| **Swagger API Docs**  | [http://localhost:4000/api/docs](http://localhost:4000/api/docs)     |
| **Local Email Inbox** | [http://localhost:8025](http://localhost:8025)                       |

_Use `http://localhost:5173` (matching `APP_URL`) so cookie-origin checks accept auth requests._

### Option B: External PostgreSQL Server

1. Copy `backend/.env.example` to `backend/.env` and configure your `DATABASE_URL`, `JWT_SECRET` (32+ characters), and SMTP settings.
2. Run generation, migration, seeding, and startup (skip `npm run db:local`):

   ```sh
   npm install
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   npm run dev
   ```

### Demo Workspace Accounts

`npm run db:seed` is idempotent and creates a sample organization (**Acme Studio**) with six team members, four projects (`WEB`, `APP`, `DSN`, `MKT`), 32 tasks, eight milestones, labels, checklists, comments, notifications, and activity entries. All sample users share the password configured in `backend/.env` (`SEED_PASSWORD`):

| Role         | Email                                                    | Notes                                              |
| :----------- | :------------------------------------------------------- | :------------------------------------------------- |
| **Admin**    | Value of `SEED_EMAIL` (`alex@taskflow.local` by default) | Check `backend/.env` for generated `SEED_PASSWORD` |
| **Manager**  | `sophie.chen@taskflow.local`                             | Project & task management access                   |
| **Employee** | `james.wilson@taskflow.local`                            | Assigned task execution & collaboration            |

---

## Docker & Production Deployment

1. Copy the root `.env.example` to `.env` and replace all placeholder secrets (`POSTGRES_PASSWORD`, `JWT_SECRET`, `SEED_PASSWORD`).
2. Start the full stack (`postgres:17-alpine`, `api`, `web`, `mailpit`):

   ```sh
   docker compose up --build -d
   docker compose exec api npm run db:seed
   ```

- **App Entry Point:** [http://localhost:8080](http://localhost:8080) (Nginx serves the production SPA and proxies `/api/` and `/socket.io/`)
- **Mailpit UI:** [http://localhost:8025](http://localhost:8025)
- **Persistence:** Named Docker volumes (`postgres_data`, `uploads`) preserve database state and uploaded attachments across restarts. Migrations execute automatically before the API boots.

For public internet deployments:

- Terminate TLS at a reverse proxy or load balancer and set `APP_URL=https://your-domain.com` and `COOKIE_SECURE=true`.
- Point `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM` to a production email provider (do not expose the development mail container publicly).
- Back up PostgreSQL and the private `/app/backend/uploads` volume regularly.

---

## Environment Variables

Configure `backend/.env` for npm workspace development or root `.env` for Docker Compose.

| Variable                                      | Description                                               | Default / Example                          |
| :-------------------------------------------- | :-------------------------------------------------------- | :----------------------------------------- |
| `DATABASE_URL`                                | PostgreSQL connection string                              | Local helper uses port `5433`              |
| `JWT_SECRET`                                  | Secret key for signing JWTs (**required**, min 32 chars)  | Random hex string                          |
| `PORT`                                        | Backend API listening port                                | `4000`                                     |
| `HOST`                                        | Backend bind address                                      | `127.0.0.1` (`0.0.0.0` in Docker)          |
| `APP_URL`                                     | Exact allowed frontend origin & email link base URL       | `http://localhost:5173` (Compose: `:8080`) |
| `COOKIE_SECURE`                               | Enforce HTTPS-only refresh cookies (`true` in HTTPS prod) | `false` for local HTTP                     |
| `SMTP_HOST`                                   | Outbound SMTP hostname                                    | `localhost` (`mail` in Compose)            |
| `SMTP_PORT`                                   | Outbound SMTP port                                        | `1025`                                     |
| `SMTP_FROM`                                   | Sender address for account emails                         | `TaskFlow <hello@taskflow.local>`          |
| `SMTP_USER` / `SMTP_PASSWORD` / `SMTP_SECURE` | Optional SMTP auth credentials & TLS flag                 | Empty / `false`                            |
| `SEED_EMAIL`                                  | Admin account email created by `db:seed`                  | `alex@taskflow.local`                      |
| `SEED_PASSWORD`                               | Demo password used by `db:seed` (min 10 chars)            | Randomly generated locally                 |
| `POSTGRES_PASSWORD`                           | Docker Compose PostgreSQL password (URL-safe hex)         | Required in root `.env`                    |

---

## API Reference & Examples

Interactive API documentation is served via Swagger UI at `/api/docs`, with the machine-readable OpenAPI 3.0.3 schema at `/api/openapi.json`.

- Success envelopes return `{ "data": ... }` (with optional `meta` for paginated endpoints like `GET /api/tasks` and `GET /api/workspace/audit`).
- Error envelopes return `{ "error": "Readable message" }` with standard HTTP status codes (`400`, `401`, `403`, `404`, `409`).

```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "YOUR_SEED_EMAIL",
  "password": "YOUR_SEED_PASSWORD"
}
```

```http
GET /api/tasks?page=1&limit=20&status=IN_PROGRESS&priority=HIGH&sort=dueDate
Authorization: Bearer YOUR_ACCESS_TOKEN
```

```http
POST /api/projects
Authorization: Bearer YOUR_ACCESS_TOKEN
Content-Type: application/json

{
  "name": "Customer Portal",
  "key": "PORTAL",
  "description": "Self-service customer hub"
}
```

```http
PATCH /api/tasks/YOUR_TASK_UUID
Authorization: Bearer YOUR_ACCESS_TOKEN
Content-Type: application/json

{
  "status": "IN_PROGRESS",
  "position": 1500
}
```

---

## Testing & Verification

With PostgreSQL running and migrations applied:

```sh
npm test                 # Run Jest + Supertest integration suites against PostgreSQL
npm run build            # Type-check and build both backend and frontend bundles
npm audit --omit=dev     # Audit production dependencies
```

- **Integration Suites (`backend/tests/`):**
  - `accounts.test.ts` verifies registration, email-bound verification codes, expiry, resend cooldown, persistent attempt limits, concurrent single-use redemption, password reset, and session invalidation (with the mail adapter mocked for deterministic code capture).
  - `api.test.ts` exercises organization isolation, RBAC enforcement, project/task CRUD, filtering/pagination, Kanban positioning, dependency cycle rejection, blocked completion rules, file upload MIME/magic-byte validation, comments, and report CSV generation against a real PostgreSQL instance.
- **End-to-End Smoke Script (`scripts/smoke.mjs`):**
  With the API, seeded database, and local mail inbox running:

  ```sh
  npm run test:smoke
  ```

  Verifies live registration, actual SMTP delivery via port `1025`/`8025`, account verification, authenticated Socket.IO connections, multi-tenant room isolation, and socket revocation on password changes.

See [`docs/verification.md`](docs/verification.md) for the full phase-by-phase implementation and verification boundary notes.

---

## CI/CD Workflows

- **Continuous Integration ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)):** Runs on pushes to `main` and pull requests. Spins up `postgres:17-alpine`, generates Prisma client, runs migrations, builds frontend & backend, runs `npm test`, runs high-severity production `npm audit`, uploads the `frontend/dist` artifact, and validates both `backend/Dockerfile` and `frontend/Dockerfile` builds.
- **Release & Optional Deploy ([`.github/workflows/release.yml`](.github/workflows/release.yml)):** Manual `workflow_dispatch` workflow that builds and pushes tagged API and Web images to GitHub Container Registry (`ghcr.io`) and optionally deploys over SSH using [`compose.production.yaml`](compose.production.yaml) when repository environment secrets (`DEPLOY_SSH_PRIVATE_KEY`, `DEPLOY_SSH_KNOWN_HOSTS`, `DEPLOY_HOST`, `DEPLOY_USER`) are configured.

---

## Architectural Notes & Roadmap

- **Tenancy Model:** Visibility is scoped to the authenticated user's organization. Future extensions include private project access controls, multi-organization switching, SSO/MFA, and self-service organization deletion.
- **Realtime Scaling:** Socket.IO currently uses an in-memory single-process adapter; horizontal API scaling requires a shared pub/sub adapter (e.g., Redis) and distributed rate-limiting.
- **Storage & Background Jobs:** Task attachments currently reside on local disk (`backend/uploads/`). Large-scale deployments should migrate uploads to object storage (S3-compatible) with antivirus scanning, expired-token pruning, and retry queues for outbound mail.
- **Database Aggregation:** Overview and analytics endpoints aggregate tenant records in application memory; high-volume workspaces can optimize with SQL aggregations or materialized views.
