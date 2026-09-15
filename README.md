# TCFA - Timed Cognitive Fluency Assessment

A **browser-based, LAN-first, offline-capable** assessment and learning intelligence
platform for schools. TCFA measures not just correctness, but **accuracy, response
speed, and long-term growth** — building students who think quickly and accurately.

> This project follows the Project Constitution in `docs/SPECIFICATION.md`. All
> architecture and code must comply with its non-negotiable exam principles.

## Core Philosophy

- **Fairness** — identical questions for every student in the same class.
- **No guessing** — zero marks on timeout; no backtracking; no reviewing; no answer changes.
- **Speed + accuracy** — per-question response times are recorded and analysed.
- **Continuous improvement** — a permanent student timeline from Primary 1 through Primary 6.
- **Offline-first** — everything runs on the school LAN; no internet required.
- **AI is post-exam only** — interpretation, summaries, and recommendations, never during an exam.

## What's Built

| Area | Status |
|------|--------|
| Foundation: schema, auth (JWT + bcrypt), RBAC guards, envelope responses | ✅ Done |
| School & academic structure: schools, sessions/terms, classes/arms, subjects | ✅ Done |
| Question bank with approval workflow (DRAFT → PENDING_APPROVAL → APPROVED / REJECTED) | ✅ Done |
| Exam management lifecycle (DRAFT → PENDING_APPROVAL → APPROVED → PUBLISHED / CANCELLED) | ✅ Done |
| Exam execution engine (student attempt flow) | ✅ Done |
| Auto-scoring + analytics persistence (ScoreResult, TopicPerformance, StudentTermSummary, StudentTimeline) | ✅ Done |
| Analytics dashboards & reports | 🔜 In progress |
| AI post-exam insights | 🔜 Planned |
| Live exam monitoring (WebSockets) | 🔜 Planned |

## Exam Execution Engine

Built for the Constitution's non-negotiable rules — enforced **server-side**:

- One question at a time (`questionMode = ONE_AT_A_TIME`); strict per-question timers.
- `allowBacktracking` is always `false` and cannot be enabled by clients.
- Auto-zero on timeout (`timedOut`); no review, no changing answers.
- Options are deterministically seeded-shuffled per attempt when `shuffleOptions` is on.
- On submit, the scoring pipeline computes the score, grade, class rank/average, and
  persists analytics tables (`TopicPerformance`, `StudentTermSummary`,
  `StudentTimeline`) — never written directly by exam-taking code.

**Student flow:** `My Exams` list → start/resume → answer each question under its
countdown → automatic timeout or early end → result summary with %, grade, rank,
correct/timeout counts, and time spent.

## Repository Layout

```
spip/
├── backend/           # NestJS + TypeScript API (Port 4000)
│   ├── prisma/        # Schema, migrations, seed
│   └── src/
│       ├── common/    # Guards, decorators, interceptors, shared types
│       ├── modules/   # auth, users, roles, schools, academics, subjects,
│       │              #   questions, exams (incl. attempts), scoring
│       └── prisma/    # PrismaService
├── frontend/          # Next.js + TypeScript (Port 3001)
│   └── src/app/       # App Router pages + BFF /api/* proxy (spip_session cookie)
├── docker-compose.yml # Local PostgreSQL 16
└── docs/              # Specification
```

The frontend acts as a **BFF**: `/api/*` is proxied to the backend with the signed
`spip_session` cookie injected as `Authorization: Bearer <token>`, so the browser
never holds the JWT directly.

## Tech Stack

| Layer     | Technology                          |
|-----------|-------------------------------------|
| Frontend  | Next.js + TypeScript (App Router)   |
| Backend   | NestJS + TypeScript                 |
| Database  | PostgreSQL (via Prisma ORM)         |
| Auth      | JWT (8h expiry), bcrypt, RBAC guards, signed session cookie via BFF |
| Realtime  | WebSockets (live exam monitoring — planned) |

## Quick Start (Local Development)

Prerequisites: Node.js 20+, Docker (for PostgreSQL).

```powershell
# 1. Start PostgreSQL
docker compose up -d db

# 2. Backend
cd backend
npm install
npm run prisma:migrate      # apply migrations
npm run prisma:seed         # seed roles, demo school, demo users
npm run start:dev           # http://localhost:4000/api/v1

# 3. Frontend
cd ../frontend
npm install
npm run dev                 # http://localhost:3001
```

## Seed Accounts (Development Only)

| Role          | Email                    | Password          |
|---------------|--------------------------|-------------------|
| Super Admin   | superadmin@spip.local    | SuperAdmin@123    |
| School Admin  | schooladmin@spip.local   | SchoolAdmin@123   |
| Teacher       | teacher@spip.local       | Teacher@123       |
| Student       | student@spip.local       | Student@123       |

> **Security note:** Change all passwords and the `JWT_SECRET` in `backend/.env`
> before any non-development deployment.

## Development Roadmap

1. **Phase 1 — Foundation** (✅): schema, auth, roles, seed, CI-ready lint/build.
2. **Phase 2 — Auth & Academic Structure** (✅): schools, sessions/terms,
   classes/arms, subjects, question bank with approval workflow.
3. **Phase 3 — Exam Engine** (✅): exam lifecycle management, one-question-at-a-time,
   per-question timers, auto-zero on timeout, no backtracking, student attempt flow,
   auto-scoring and analytics persistence.
4. **Phase 4/5 — Analytics & Intelligence** (in progress): dashboards, reports,
   AI post-exam insights (never during exams).
5. **Phase 6+ — Hardening** (planned): security, tests, load testing, deployment, pilot.

## Conventions & Commands

- TypeScript **strict mode** everywhere; lint + format enforced.
- API responses are standardized: `{ success, data, timestamp }`.
- All endpoints are versioned under `/api/v1` and role-scoped (non-super-admins only
  see records within their `schoolId`).
- Backend: `npm run lint`, `npm run build`, `npm test`, `npm run start:dev`.
- Frontend: `npm run lint`, `npm run build`, `npm run dev`.
- Database: `npm run prisma:migrate`, `npm run prisma:seed`, `npm run prisma:studio`.
- **Always** run backend `lint` + `build` and frontend `lint` + `build` after changes.
