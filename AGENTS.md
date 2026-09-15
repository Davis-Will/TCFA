# AGENTS.md - Engineering Guide for AI Agents

This file guides any AI or developer working on SPIP. Follow these rules.

## Non-Negotiable Exam Principles (Constitution, Ch. 19)
- Same questions for every student in a given class.
- One question at a time; strict per-question timers.
- Zero on timeout; **no backtracking, no review, no changing answers**.
- AI is **post-exam only** (interpretation, summaries, recommendations) — never during an exam.

## Fixed Tech Stack
- Frontend: Next.js + TypeScript (App Router, `@/lib/*` alias), Tailwind.
- Backend: NestJS + TypeScript, Prisma ORM, PostgreSQL.
- Auth: JWT + bcrypt; RBAC via guards; standardized response envelope.

## Commands
- Backend: `npm run lint`, `npm run build`, `npm test`, `npm run start:dev`.
- DB: `npm run prisma:migrate`, `npm run prisma:seed`, `npm run prisma:studio`.
- Frontend: `npm run lint`, `npm run build`, `npm run dev`.
- ALWAYS run backend `lint` + `build` and frontend `lint` + `build` after changes.

## Conventions
- TypeScript strict mode in both apps. No `any` unless unavoidable.
- API: versioned `/api/v1`, standardized `{ success, data, timestamp }`.
- Prisma schema is the single source of truth; run `prisma migrate dev` for changes.
- Role scoping: non-super-admins may only access records within their `schoolId`.
- Exams are created per `class` (+ optional `classArm`), per `subject`, per `term`.
- Analytics tables (TopicPerformance, StudentTermSummary, StudentTimeline) are fed
  by the scoring pipeline, never written directly by exam-taking code.

## Module Layout (backend/src)
- `common/` — guards, decorators, interceptors, types (do not put features here).
- `prisma/` — PrismaService (global).
- `modules/<feature>/` — controller + service + dto (+ strategies/submodules).

## Verification Loop
1. Implement.
2. `npm run lint` (backend + frontend) — must pass.
3. `npm run build` (backend + frontend) — must pass.
4. If DB schema changed: `prisma migrate dev`, regenerate client, re-seed if needed.
