# SkillSkuul — Technical Architecture & Discovery Document

> **Document Status:** `DRAFT — DISCOVERY PHASE`
> **Implementation Gate:** Pending business requirement confirmation and stakeholder approval. No application code has been written.
> **Architecture Style:** Modular Monolith (`Next.js App Router` +  `NestJS` + `PostgreSQL / Prisma`)

---

## 1. Executive Summary & Current Baseline

### 1.1 Confirmed Repository Structure
```text
skiilskuul/
├── backend/    # Empty — reserved for NestJS REST API (TypeScript strict mode)
├── frontend/   # Empty — reserved for Next.js App Router UI (TypeScript strict mode)
└── PROJECT_ARCHITECTURE.md
```

### 1.2 Confirmed Technology Stack
| Layer | Technology |
| :--- | :--- |
| **Frontend** | React.js, Next.js (App Router), TypeScript (strict), Tailwind CSS |
| **Backend** | Node.js, NestJS, TypeScript (strict), REST API, Modular Monolith |
| **Database** | PostgreSQL, Prisma ORM |
| **Under Evaluation** | Redis, JWT + Refresh Token Rotation, Secure HttpOnly Cookies, Swagger/OpenAPI, Docker, Jest, Git/GitHub |

### 1.3 Guiding Architectural Principles
1. **Modular Monolith First:** Clean internal module boundaries allow extracting services later if scale demands it, without paying distributed-system complexity up front.
2. **Strict Separation of Concerns:** Frontend handles presentation, routing, UX, and lightweight view state; Backend owns business rules, authorization, validation, and data persistence.
3. **Zero Speculative Domain Modeling:** No domain-specific tables, endpoints, or workflows will be finalized until SkillSkuul's business requirements are confirmed.
4. **Security by Default:** Deny-by-default authorization, strict input validation, zero hardcoded secrets, and least-privilege access at every layer.
5. **SOLID & TypeScript Strict Mode:** Both `backend/` and `frontend/` will enforce `strict: true`, explicit contracts (DTOs/schemas), and testable dependency injection.

---

## 2. Task 1: Requirement Discovery

### 2.1 Discovery Status Matrix

| Discovery Area | Status | What Is Missing |
| :--- | :--- | :--- |
| **Application Purpose** | `Unanswered` | Core problem solved, platform model (e.g., B2C marketplace, B2B/institutional SaaS, cohort-based learning, internal LMS, certification/skills tracker, etc.). |
| **Target Users** | `Unanswered` | Primary personas, geographies, expected concurrent users at launch vs. 12 months, web-only vs. mobile app roadmap. |
| **User Roles** | `Unanswered` | Exact role list, permission matrix, whether a user can hold multiple roles, and whether multi-tenancy (organizations/tenants) is required. |
| **Main Business Modules** | `Unanswered` | Core domain capabilities required for MVP vs. later phases. |
| **Functional Requirements** | `Unanswered` | Key end-to-end user journeys, workflows, approvals, notifications, reporting/analytics, search/filtering, content uploads. |
| **Non-Functional Requirements** | `Unanswered` | SLA/uptime targets, latency targets, accessibility (WCAG), i18n/localization, compliance (GDPR/SOC 2/FERPA/DPDP), data retention/audit needs. |
| **Authentication Requirements** | `Unanswered` | Email/password vs. OAuth/SSO (Google, Microsoft, SAML), MFA/2FA, email verification, password policy, account lockout, invite-only vs. open signup. |
| **Authorization Requirements** | `Unanswered` | Pure RBAC vs. resource-level ownership/ABAC, tenant isolation, admin impersonation rules. |
| **Database Requirements** | `Unanswered` | Expected data volume, soft-delete vs. hard-delete policy, audit history requirements, full-text search needs. |
| **Integration Requirements** | `Unanswered` | Payments (Stripe/Razorpay/etc.), email/SMS (SES/Resend/Twilio), object storage (S3/R2/GCS), video/live streaming, calendar, webhooks, analytics. |

### 2.2 Essential Questions Requiring Answers

#### A. Product & Business Model
1. What exactly does **SkillSkuul** do, and who is the primary customer (individual learners/users, teams/companies, schools/institutions, or creators/instructors)?
2. Is this a **single-tenant** platform or **multi-tenant** (separate organizations/workspaces with isolated data)?
3. What are the **3–5 core features required for MVP** (explicitly separating *must-have now* from *future roadmap*)?

#### B. Users, Roles & Access
4. What user roles exist in MVP, and what can each role create, read, update, delete, or approve?
5. Can a single account hold **multiple roles** (e.g., both Creator and Learner)?
6. Is registration **open self-signup**, **invite-only**, or **admin-provisioned**?

#### C. Authentication & Security
7. Which login methods are required for MVP: email/password only, social login (Google/GitHub/Microsoft), enterprise SSO, or MFA?
8. Are email verification and self-service password reset required in MVP?
9. Are there specific **regulatory/compliance** requirements (GDPR, FERPA, HIPAA, SOC 2, data residency)?

#### D. Domain Data & Integrations
10. What external services are needed in MVP (payments, email/SMS, file/video storage, live meetings, certificates, push notifications)?
11. What types of files or media will users upload (images, PDFs, videos), and what are approximate size/volume limits?
12. Are **audit logs** or **soft deletes** required for business records?

#### E. Scale, Deployment & Operations
13. What is the expected scale at launch (users, concurrent requests) and target cloud/hosting environment (AWS, GCP, Azure, Railway, Render, VPS/Docker)?
14. Are there budget/team constraints that affect adopting **Redis**, **Docker**, and managed queues early?

---

## 3. Task 2: System Architecture

### 3.1 High-Level Architecture Diagram

```mermaid
flowchart LR
    Browser["User Browser"]
    FE["Next.js App Router\n(SSR / RSC / Client UI)"]
    API["NestJS Modular Monolith\n(REST API + Swagger)"]
    DB[("PostgreSQL\n(Prisma ORM)")]
    Cache[("Redis (Optional)\nCache / Rate Limit / Queues")]
    Storage["Object Storage (TBD)\nS3 / R2 / GCS"]
    Email["Email/Notification Provider (TBD)"]

    Browser -->|HTTPS| FE
    FE -->|Server/Client REST + Cookies| API
    Browser -->|HTTPS + Credentials| API
    API -->|Prisma Client| DB
    API -.->|When enabled| Cache
    API -.->|Signed URLs| Storage
    API -.->|Async/REST| Email
```

### 3.2 Frontend Architecture (Next.js App Router)
- **Rendering Strategy:** Default to **React Server Components (RSC)** for initial data loading, SEO, and minimal client JS bundle. Use `'use client'` only for interactive islands (forms, modals, stateful tables, real-time widgets).
- **BFF / API Communication:** Strongly typed API client wrapper over `fetch` communicating with NestJS `/api/v1/*`. When deploying on separate origins or subdomains, evaluate cookie domain + CORS vs. Next.js Route Handler proxy for simplified same-origin cookie handling.
- **Boundary Rule:** Frontend never connects directly to PostgreSQL or exposes backend secrets.

### 3.3 Backend Architecture (NestJS Modular Monolith)
Request lifecycle pipeline:
```text
HTTP Request
  → Security Headers (Helmet) & CORS
  → Rate Limiter (ThrottlerGuard)
  → Request Logging / Correlation ID Middleware
  → Authentication Guard (JwtAuthGuard)
  → Authorization Guard (RolesGuard / PolicyGuard)
  → Validation Pipe (DTO validation + whitelist + transform)
  → Controller (thin HTTP adapter)
  → Service (domain logic & transactions)
  → Repository / PrismaService (data access)
  → Response Transform Interceptor
  → Global Exception Filter (standardized error payload)
```

### 3.4 Database Architecture (PostgreSQL + Prisma)
- Single PostgreSQL database owned exclusively by the NestJS backend.
- Schema changes managed exclusively via versioned **Prisma Migrations** (`prisma migrate`).
- **Connection Management:** Singleton `PrismaService` with graceful shutdown hooks (`onModuleDestroy`). Use PgBouncer or Prisma Accelerate if horizontal scaling exhausts DB connections.
- **Transactions:** Use `prisma.$transaction()` for multi-write atomic operations.

### 3.5 API Communication Standards
- **Style:** RESTful JSON over HTTPS.
- **Versioning:** URI prefix `/api/v1/...`.
- **Standardized Response Envelope:**
  ```json
  {
    "success": true,
    "data": {},
    "meta": { "page": 1, "limit": 20, "total": 100 }
  }
  ```
- **Standardized Error Envelope:**
  ```json
  {
    "success": false,
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Human-readable summary",
      "details": [],
      "requestId": "req_01J...",
      "timestamp": "2026-12-21T10:00:00.000Z"
    }
  }
  ```
- **Documentation:** OpenAPI 3.0 generated via `@nestjs/swagger` (disabled or protected in production if API is private).

### 3.6 Authentication & Authorization Flow

```mermaid
sequenceDiagram
    participant U as User / Browser
    participant FE as Next.js Frontend
    participant API as NestJS API
    participant DB as PostgreSQL

    U->>FE: Submit credentials
    FE->>API: POST /api/v1/auth/login
    API->>DB: Lookup user & verify password hash
    API->>DB: Store hashed refresh token session
    API-->>FE: 200 OK + Set-Cookie (HttpOnly, Secure, SameSite)
    FE->>API: GET /api/v1/protected (cookies attached)
    API->>API: Validate access token + role/permission guard
    API-->>FE: 200 OK + data
    Note over FE,API: On 401 (expired access token)
    FE->>API: POST /api/v1/auth/refresh (refresh cookie)
    API->>DB: Verify & rotate refresh token (revoke old)
    API-->>FE: New access + refresh cookies
```

- **Authentication:** Short-lived JWT Access Token (e.g., 15 min) + long-lived opaque/JWT Refresh Token (e.g., 7–30 days) stored **hashed** in DB (or Redis) for revocation and rotation.
- **Authorization:** Deny-by-default global `JwtAuthGuard` with explicit `@Public()` decorator for open endpoints. Role/permission checks enforced via `@Roles()` / `@Permissions()` metadata and resource ownership checks inside services.

### 3.7 Error Handling & Logging
- **Error Handling:** Domain/application services throw typed NestJS `HttpException` subclasses or custom domain errors mapped by a global `AllExceptionsFilter`. Internal stack traces and DB errors are **never** leaked to clients in production.
- **Logging:** Structured JSON logging (e.g., `pino` via `nestjs-pino` or Winston) with `requestId` correlation IDs, HTTP method/path, status code, duration, and user ID. Sensitive fields (`password`, `token`, `cookie`, `authorization`) are explicitly redacted.

### 3.8 Deployment Architecture (Target Baseline)
- **Containerization:** Multi-stage `Dockerfile` per app (`frontend/`, `backend/`) for reproducible builds, plus `docker-compose.yml` for local PostgreSQL (and optional Redis).
- **Environments:** `local` → `staging` → `production`, each with isolated databases and secret stores.
- **CI/CD (GitHub Actions):** Lint → Typecheck (`tsc --noEmit`) → Unit & Integration Tests → Build → Security Audit → Deploy & Run Prisma migrations safely.

### 3.9 Evaluation of Proposed Additional Technologies

| Technology | Recommendation | Rationale / Trade-off |
| :--- | :--- | :--- |
| **Redis** | `Defer until needed` | Great for distributed rate limiting, caching, token blacklists, and background queues (BullMQ). Start without it unless multi-instance deployment, heavy caching, or async jobs are required in MVP. |
| **JWT Auth** | `Adopt (with refresh rotation)` | Fast stateless access checks; pairing with DB-stored hashed refresh tokens solves instant revocation/logout without hitting DB on every request. |
| **Secure Cookies** | `Adopt` | `HttpOnly` + `Secure` + `SameSite` cookies dramatically reduce XSS token-theft risk compared to `localStorage`. Requires explicit CSRF & CORS discipline. |
| **Swagger / OpenAPI** | `Adopt` | Auto-generates living API docs from NestJS DTOs and accelerates frontend-backend integration. |
| **Docker** | `Adopt` | Guarantees identical PostgreSQL/runtime versions across developer machines and CI/CD. |
| **Jest** | `Adopt` | Standard in NestJS ecosystem for unit and integration/e2e tests (`supertest`). |
| **Git & GitHub** | `Adopt` | Version control, branch protection, PR reviews, and GitHub Actions CI. |

---

## 4. Task 3: Database Design

> [!IMPORTANT]
> **No speculative business tables are defined yet.**
> Per strict engineering rules, domain entities (e.g., courses, cohorts, enrollments, skills, products, orders, etc.) will only be designed after the business requirements in Section 2 are answered and approved.

### 4.1 Database Standards & Normalization Strategy
- **Normalization:** Target **3NF** for transactional integrity; denormalize only when measured read performance demands it.
- **Primary Keys:** UUIDv4/UUIDv7 (or CUID2) for public-facing entities to prevent sequential ID enumeration.
- **Naming Conventions:** `snake_case` tables/columns in PostgreSQL (via Prisma `@@map` / `@map`), `PascalCase` models and `camelCase` fields in Prisma/TypeScript.
- **Timestamps:** Mandatory `created_at` (`TIMESTAMPTZ`) and `updated_at` (`TIMESTAMPTZ`) on every table.
- **Soft Deletes:** Use `deleted_at` (`TIMESTAMPTZ NULL`) **only** on tables where auditability/recovery is confirmed by business requirements (remembering partial unique indexes for soft-deleted rows).
- **Indexing Policy:** Index all foreign keys, frequent filter/sort columns, and composite lookup patterns. Never add redundant indexes.
- **Constraints:** Enforce integrity at the DB level (`NOT NULL`, `UNIQUE`, `FOREIGN KEY` with explicit `onDelete` behavior, `CHECK` constraints where appropriate) — not just in application code.

### 4.2 Baseline Identity Skeleton (Proposed — Pending Confirmation)
Only universal platform entities are sketched below as a **non-binding baseline** to be finalized once auth/role/tenancy answers are received:

| Entity (Proposed) | Purpose | Key Attributes (Conceptual) | Constraints / Indexes |
| :--- | :--- | :--- | :--- |
| `users` | Platform identity record | `id` (PK), `email`, `password_hash`, `status`, `email_verified_at`, `created_at`, `updated_at` | `UNIQUE(email)` (case-insensitive / normalized lowercase) |
| `roles` *(if dynamic)* | Role catalog *(alternatively enum if fixed)* | `id` (PK), `name`, `description` | `UNIQUE(name)` |
| `user_roles` *(if multi-role)* | M:N join between users and roles | `user_id` (FK), `role_id` (FK), `assigned_at` | Composite `PK(user_id, role_id)` |
| `refresh_sessions` | Revocable refresh-token rotation store | `id` (PK), `user_id` (FK), `token_hash`, `expires_at`, `revoked_at`, `user_agent`, `ip_address`, `created_at` | `UNIQUE(token_hash)`, `INDEX(user_id)`, `INDEX(expires_at)` |

*All domain entities, relationships, tenant keys (`organization_id`), and audit tables remain **TBD** until Discovery Sign-off.*

---

## 5. Task 4: Backend Module Design (NestJS)

### 5.1 Proposed Folder Structure (`backend/src/`)
```text
backend/src/
├── main.ts                     # Bootstrap, Helmet, CORS, Pipes, Swagger, Versioning
├── app.module.ts               # Root composition module
├── config/                     # Typed env loading & validation (Zod / Joi / class-validator)
├── common/                     # Shared cross-cutting building blocks
│   ├── decorators/             # @Public(), @CurrentUser(), @Roles()
│   ├── filters/                # AllExceptionsFilter
│   ├── guards/                 # JwtAuthGuard, RolesGuard
│   ├── interceptors/           # ResponseTransformInterceptor, LoggingInterceptor
│   ├── middleware/             # RequestIdMiddleware
│   └── dto/                    # PaginationQueryDto, ApiResponseDto
├── modules/
│   ├── health/                 # Liveness & readiness probes (/health)
│   ├── database/               # Global PrismaModule & PrismaService
│   ├── auth/                   # Authentication & session rotation
│   ├── users/                  # User profile & account lifecycle
│   └── [domain-modules]/       # TBD — added only after requirement approval
└── prisma/
    ├── schema.prisma
    └── migrations/
```

### 5.2 Core Platform Modules

| Module | Responsibilities | Controllers & Endpoints (Baseline) | Services | DTOs | Guards / Permissions |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`ConfigModule`** | Validate & expose typed environment variables; fail fast on missing secrets. | None | `ConfigService` | Env schema | Internal only |
| **`DatabaseModule`** | Manage PostgreSQL connection lifecycle via Prisma. | None | `PrismaService` | None | Internal only |
| **`HealthModule`** | Liveness/readiness checks for orchestrators & load balancers. | `GET /api/v1/health`, `GET /api/v1/health/ready` | `HealthService` | Health response | `@Public()` |
| **`AuthModule`** | Register (if open), login, logout, refresh token rotation, current session check. | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` | `AuthService`, `TokenService`, `PasswordService` | `RegisterDto`, `LoginDto`, `AuthResponseDto` | `@Public()` for login/register/refresh; `JwtAuthGuard` for logout/me; strict rate limits |
| **`UsersModule`** | Read/update own profile; admin user lookup/status management *(scoped per confirmed roles)*. | `GET /users/me`, `PATCH /users/me` *(admin endpoints TBD)* | `UsersService` | `UpdateProfileDto`, `UserResponseDto` | `JwtAuthGuard` + ownership check (`RolesGuard` for admin ops) |

### 5.3 Future Business Module Template
Once business requirements are confirmed, each domain module will follow a consistent vertical slice:
- `<module>.module.ts` — wires controller, service, exported providers
- `<module>.controller.ts` — thin HTTP layer, Swagger decorators, DTO binding
- `<module>.service.ts` — business rules, ownership checks, Prisma transactions
- `dto/` — strictly typed request/response DTOs
- `*.spec.ts` — unit tests; `test/*.e2e-spec.ts` — integration tests

---

## 6. Task 5: Frontend Architecture (Next.js App Router)

### 6.1 Proposed Folder Structure (`frontend/src/`)
```text
frontend/src/
├── app/
│   ├── layout.tsx              # Root layout, fonts, global providers
│   ├── globals.css             # Tailwind CSS setup & design tokens
│   ├── error.tsx               # Segment error boundary
│   ├── not-found.tsx           # 404 page
│   ├── (public)/               # Public marketing/landing routes (TBD)
│   ├── (auth)/                 # Login, register, reset-password routes
│   │   ├── layout.tsx
│   │   ├── login/page.tsx
│   │   └── register/page.tsx
│   └── (app)/                  # Authenticated app shell (layout + nav)
│       ├── layout.tsx
│       └── dashboard/page.tsx  # Placeholder shell (features TBD)
├── components/
│   ├── ui/                     # Reusable primitives (Button, Input, Modal, Table, etc.)
│   ├── layout/                 # Header, Sidebar, Footer, Shell
│   └── features/               # Domain-specific feature components (TBD)
├── lib/
│   ├── api/                    # Typed fetch client, interceptors, endpoint modules
│   ├── auth/                   # Session helpers & route protection utilities
│   ├── validation/             # Shared Zod schemas for forms
│   └── utils/                  # Formatting, className (`cn`) helpers
├── hooks/                      # Reusable client hooks
├── types/                      # Shared TypeScript interfaces / API types
└── middleware.ts               # Lightweight edge route gating (redirect unauthenticated users)
```

### 6.2 Key Frontend Patterns
- **State Management:**
  - *Server state:* Next.js Server Components + optional **TanStack Query** (once complex client-side mutations/caching emerge).
  - *Local UI state:* React `useState` / `useReducer`.
  - *Global client state:* Minimal React Context (or Zustand only if genuinely needed).
- **API Service Layer:** Centralized `apiClient` handling base URL, `credentials: 'include'`, JSON parsing, automatic single-flight token refresh on `401`, and typed error normalization.
- **Form Validation:** `react-hook-form` + `zod` (matching backend DTO constraints for fast UX feedback; backend remains the source of truth).
- **Authentication Handling:** Never store JWTs in `localStorage`. Rely on `HttpOnly` cookies; `middleware.ts` performs fast optimistic redirect checks, while the backend strictly enforces authentication on every API call.
- **Error Handling:** Typed API error classes + route-level `error.tsx` boundaries + user-friendly inline form errors and toast notifications.

---

## 7. Task 6: Security Architecture

| Security Control | Implementation Strategy |
| :--- | :--- |
| **Password Hashing** | **Argon2id** (preferred, memory-hard) or bcrypt (cost ≥ 12) with per-user salt. Never log or return `password_hash`. |
| **Authentication** | Short-lived JWT Access Token (15 min) + opaque/JWT Refresh Token (7–30 days). |
| **Refresh Token Rotation** | Each `/auth/refresh` invalidates the presented token and issues a new one. Reuse of a revoked token triggers family/session revocation (theft detection). |
| **Session Management** | Tokens delivered via `HttpOnly`, `Secure` (prod), `SameSite=Lax` (or `Strict` where compatible) cookies. Support logout from current device and logout-all-sessions. |
| **Authorization (RBAC/ABAC)** | Deny-by-default global guard; explicit role/permission decorators; **service-level ownership checks** to prevent IDOR (Insecure Direct Object Reference). |
| **Input Validation** | NestJS `ValidationPipe` with `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`. Reject unexpected fields. |
| **SQL Injection Prevention** | Parameterized queries exclusively via Prisma ORM. Raw SQL (`$queryRaw`) strictly forbidden unless parameterized and code-reviewed. |
| **XSS Protection** | React auto-escaping, avoid `dangerouslySetInnerHTML`, strict Content-Security-Policy (CSP) headers, sanitize any user-rendered rich text/HTML. |
| **CSRF Protection** | `SameSite` cookies + origin/referer verification and/or double-submit CSRF token header on state-changing routes when frontend and backend are cross-site. |
| **CORS** | Strict allowlist loaded from environment variables (never `*` with `credentials: true`). |
| **Rate Limiting** | `@nestjs/throttler` with stricter limits on `/auth/*` endpoints (login, register, refresh, password reset). Move storage to Redis when running multiple API instances. |
| **Secrets & Env Vars** | `.env` git-ignored; `.env.example` committed with placeholders only; startup validation fails fast if required secrets are missing. |
| **Sensitive Data Protection** | Field allowlisting via response DTOs (never return raw Prisma entities directly); PII redaction in logs; HTTPS enforced in production. |

---

## 8. Task 7: Development Roadmap

Each phase is small, independently testable, and gated on the previous phase.

### Phase 0: Discovery & Architecture Sign-off *(Current Phase)*
- **Objective:** Confirm all business requirements and approve `PROJECT_ARCHITECTURE.md`.
- **Tasks:** Answer Section 2.2 questions → finalize roles, tenancy, MVP modules, and ER diagram.
- **Expected Files:** Updated `PROJECT_ARCHITECTURE.md` with confirmed domain specs & ERD.
- **Dependencies:** Stakeholder input.
- **Acceptance Criteria:** Zero unanswered MVP blockers; explicit sign-off to start coding.
- **Testing:** Design/security review checklist.

### Phase 1: Foundation & Project Scaffolding
- **Objective:** Initialize clean, strict TypeScript workspaces for `backend/` and `frontend/` plus local Postgres.
- **Tasks:** Scaffold NestJS app, Next.js App Router app, ESLint/Prettier, `strict: true`, `.env.example`, Docker Compose for PostgreSQL, health endpoint.
- **Expected Files:** `backend/package.json`, `frontend/package.json`, `docker-compose.yml`, `.env.example`, `backend/src/modules/health/*`.
- **Dependencies:** Phase 0 approval.
- **Acceptance Criteria:** Both apps build cleanly; `GET /api/v1/health` returns `200 OK`; DB connection verified.
- **Testing:** Unit/e2e test for `/health`, typecheck & build checks.

### Phase 2: Database Baseline & Core Backend Pipeline
- **Objective:** Configure Prisma, migrations, global validation, response/error envelopes, logging, Helmet, CORS, Swagger, and rate limiting.
- **Tasks:** Add `DatabaseModule`, `ConfigModule`, global filters/interceptors/pipes, initial baseline migration.
- **Expected Files:** `backend/prisma/schema.prisma`, `backend/src/common/*`, `backend/src/modules/database/*`.
- **Dependencies:** Phase 1.
- **Acceptance Criteria:** Invalid requests return standardized error envelope; Swagger docs render at `/docs` (dev); migrations apply cleanly from scratch.
- **Testing:** Integration tests for validation pipe, exception filter, and DB connectivity.

### Phase 3: Authentication, Authorization & User Management
- **Objective:** Deliver secure cookie-based auth with refresh token rotation, RBAC guards, and profile endpoints.
- **Tasks:** Implement `AuthModule`, `UsersModule`, `JwtAuthGuard`, `RolesGuard`, rate limits on auth routes.
- **Expected Files:** `backend/src/modules/auth/*`, `backend/src/modules/users/*`.
- **Dependencies:** Phase 2.
- **Acceptance Criteria:** Register/login/refresh/logout/me work end-to-end; revoked refresh token reuse is blocked; unauthenticated access returns `401`; unauthorized role returns `403`.
- **Testing:** Unit tests (hashing, token rotation) + e2e security tests (401/403/refresh reuse/IDOR).

### Phase 4: Frontend Shell, Auth Integration & Design System
- **Objective:** Build Next.js App Router shell, reusable UI primitives, API client, and working auth flows.
- **Tasks:** Implement `apiClient` with refresh handling, `(auth)` pages, `(app)` layout shell, form validation (`react-hook-form` + `zod`), route gating.
- **Expected Files:** `frontend/src/lib/api/*`, `frontend/src/components/ui/*`, `frontend/src/app/(auth)/*`, `frontend/src/app/(app)/*`.
- **Dependencies:** Phase 3.
- **Acceptance Criteria:** Users can sign in, persist session across reload, refresh silently, and log out; protected routes redirect unauthenticated users.
- **Testing:** Component/form validation tests + end-to-end smoke check.

### Phase 5: MVP Domain Modules *(Iterative, Defined After Phase 0)*
- **Objective:** Implement confirmed SkillSkuul business features as vertical slices (backend module + migrations + frontend UI + tests).
- **Tasks/Files:** *To be enumerated after Phase 0 sign-off.*
- **Dependencies:** Phase 4.
- **Acceptance Criteria:** Each slice meets its confirmed functional, security, and performance criteria.
- **Testing:** Unit, integration, and e2e tests per module.

### Phase 6: Hardening, Observability & Deployment Readiness
- **Objective:** Production readiness pass before launch.
- **Tasks:** Multi-stage Dockerfiles, GitHub Actions CI/CD, security header/CSP tuning, backup/restore verification, load sanity check, dependency audit.
- **Expected Files:** `backend/Dockerfile`, `frontend/Dockerfile`, `.github/workflows/*`.
- **Dependencies:** Phase 5.
- **Acceptance Criteria:** Zero critical vulnerabilities, reproducible container builds, CI pipeline green, staging deployment verified.
- **Testing:** Full regression suite + smoke tests against staging.

---

## 9. Key Architectural Decisions & Early Risks

### 9.1 Architecture Decision Records (Summary)
| Decision | Chosen Option | Trade-off |
| :--- | :--- | :--- |
| **System Topology** | Modular Monolith | Lower ops overhead and faster iteration vs. independent service scaling (mitigated by strict module boundaries). |
| **ORM** | Prisma | Excellent TypeScript DX, safe migrations, SQLi protection vs. occasional raw SQL needed for highly complex analytics queries. |
| **Token Storage** | `HttpOnly` Secure Cookies | Strong XSS protection vs. requiring CORS + CSRF awareness. |
| **API Style** | Versioned REST + OpenAPI | Wide tooling, simple caching, clear contracts vs. over-fetching compared to GraphQL (mitigated with focused DTOs). |
| **Redis** | Optional / Deferred | Keeps MVP infrastructure simple vs. needing Redis once multi-instance rate limiting, caching, or background job queues are introduced. |

### 9.2 Early Risks & Mitigations
1. **Scope Ambiguity:** Starting code before confirming platform type/tenancy risks costly schema rewrites → *Mitigated by Phase 0 discovery gate.*
2. **Cross-Origin Cookie Complexity:** Separate domains for Next.js and NestJS can complicate `SameSite` cookies → *Mitigated by deploying under a shared parent domain or proxying API calls via Next.js.*
3. **In-Memory Rate Limiting:** `@nestjs/throttler` default store doesn't share state across multiple backend replicas → *Mitigated by adopting Redis store before horizontal scaling.*
4. **Prisma Connection Exhaustion:** Serverless or autoscaled containers can exhaust Postgres connections → *Mitigated by connection limits and pooling (PgBouncer) in production.*
5. **Authorization Drift:** Checking roles only in the UI leads to IDOR bugs → *Mitigated by deny-by-default backend guards and mandatory service-level ownership checks.*


---

## 10. Implemented School Admin Module Architecture (December 2026)

### 10.1 Current Tech Stack (Actual Repository)
- **Backend**: Node.js 22 (tested locally on v24.14.0), NestJS 11, TypeScript (strict), Prisma ORM 6.19, PostgreSQL 17/18, Argon2id, HS256 JWT + rotating `HttpOnly` refresh cookies, Helmet, Throttler, Swagger (`/api/docs`), `exceljs`, `pdfkit`, `multer`.
- **Frontend**: React 19, TypeScript, Vite 8 (dev proxy `/api` → `http://localhost:4001`), CSS custom-property design system (`src/school-admin/school-admin.css`).

### 10.2 Multi-Tenant Security & Ownership Model
- Global `JwtAuthGuard` validates Bearer access token and attaches `req.user`.
- `SchoolAdminGuard` (`src/modules/school-context/school-admin.guard.ts`) enforces:
  1. `user.role === UserRole.SCHOOL_ADMIN`.
  2. Resolves `School` strictly from PostgreSQL (`school.findFirst({ where: { adminId: user.id } })`), **never** trusting any `schoolId` from client input.
  3. Requires `school.status === SchoolStatus.APPROVED` (unless explicitly decorated with `@AllowUnapprovedSchool()`, used only on `GET /api/v1/school-admin/profile`).
  4. Attaches trusted `@CurrentSchool()` to request; every service query scopes by `schoolId`.
- Private uploads (`StoredFile`, `src/modules/storage/`) are saved outside web root (`backend/storage/uploads/`) with UUID filenames, MIME/extension/size checks, and served only through authenticated ownership-checked `GET /api/v1/files/:id/download`.

### 10.3 Database Extensions & Migration
Migration: `backend/prisma/migrations/20261224180000_add_school_admin_modules/migration.sql`
- Extended: `User`, `School`, `TeacherProfile`, `StudentProfile`.
- Added: `StoredFile`, `SchoolProfileChangeRequest`, `AcademicYear`, `TeacherSchoolAssignment`, `SchoolInvitation`, `BulkImportJob`, `BulkImportRow`, `SchoolReferenceTeacher`, `SchoolReferenceStudent`, `SchoolClub`, `ClubMembership`, `ClubActivity`, `ClubAttendance`, `SchoolEvent`, `EventInvitation`, `EventRegistration`, `Competition`, `CompetitionParticipation`, `CompetitionTeam`, `CompetitionTeamMember`, `CompetitionResult`, `SchoolAnnouncement`, `AnnouncementRead`, `Notification`, `LearningActivity`, `LearningSubmission`, `Achievement`, `AchievementVerification`, `ParentConsent`, `ConsentHistory`, `SchoolAdminSettings`, `SchoolAuditLog`.

### 10.4 Cross-Dashboard Integration Contracts
- **School Admin ↔ Super Admin**: `School.status`, `School.approvedAt`, `School.platformRemarks`, `SchoolProfileChangeRequest` (`GET/PATCH /api/v1/schools/change-requests`).
- **School Admin ↔ Teacher**: `TeacherProfile`, `TeacherSchoolAssignment` (class/section/subject/academicYear), `SchoolClub.coordinatorId`, `LearningActivity` (read-only monitoring for School Admin; teacher owns questions/keys/grading), `CompetitionParticipation.coordinatorTeacherId`.
- **School Admin ↔ Student**: `StudentProfile` (identity persists across class/year promotions), `ClubMembership`, `EventRegistration`, `SchoolAnnouncement` (audience-targeted), `Achievement` + `AchievementVerification` (`EXTERNAL_ORGANISER` lock), `ParentConsent` + `ConsentHistory` (read + reminders only for School Admin).
- **Shared Services**: `AuditService` (`SchoolAuditLog`), `NotificationsService` (`/api/v1/notifications`), `StorageService` (`/api/v1/files`).

### 10.5 The 13 School Admin Modules (Zero Static Data)
1. **Dashboard** (`/school-admin/dashboard`) — live server-side counts & feeds.
2. **School Profile** (`/school-admin/profile`) — editable fields, private docs/logo, sensitive change requests, audit history.
3. **Teacher Management** (`/teachers`) — search/filter/pagination, approve/reject (mandatory reason), request info, bulk approve, assignments, invitations, CSV/XLSX preview + confirm + error CSV + reference matching.
4. **Student Management** (`/students`) — search/filter/pagination, approve/reject, academic class/section/year update, bulk approve, invitations, CSV/XLSX preview + confirm + error CSV + reference matching.
5. **Clubs Management** (`/school-admin/clubs`) — CRUD, coordinator, memberships (capacity-checked), activities, attendance, reports.
6. **Events Management** (`/school-admin/events`) — CRUD, inter-school invitations & responses, registrations, attendance, CSV export.
7. **Competition Management** (`/school-admin/competitions`) — catalog discovery, participation, teams/members, read-only official results.
8. **Announcements** (`/school-admin/announcements`) — draft/publish/archive/delete + live targeted notification dispatch.
9. **Learning Activities** (`/school-admin/learning-activities`) — read-only monitoring + contact teacher notification.
10. **Achievements** (`/school-admin/achievements`) — evidence upload, school-level verification, external organiser lock, audit trail.
11. **Reports** (`/school-admin/reports/:type`) — 8 live reports (`students`, `teachers`, `clubs`, `events`, `competitions`, `learning`, `achievements`, `engagement`) + CSV, XLSX, PDF exports.
12. **Parent & Consent Management** (`/school-admin/consents`) — read-only masked contact, reminders, history, CSV export.
13. **Settings** (`/school-admin/settings`) — preferences, notification toggles, academic years, account, password change, active sessions, audit logs.


---

## 11. Implemented Student Dashboard Architecture (December 2026)

### 11.1 Security & Authorization (`StudentGuard`)
- `StudentGuard` (`src/modules/student-portal/student.guard.ts`) enforces:
  1. Authenticated `req.user.role === UserRole.USER`.
  2. Resolves `StudentProfile` + `School` strictly from PostgreSQL (`userId`).
  3. Requires `student.status === StudentStatus.APPROVED`, `student.isActiveInSchool === true`, and `school.status === SchoolStatus.APPROVED`.
  4. Never trusts client-supplied `studentId` or `schoolId`.
- Registration integration (`auth.service.ts`):
  - Matches `SchoolReferenceStudent` strictly by `admissionNumber + email` (never name alone).
  - Creates auditable `ParentConsent` + `ConsentHistory` records (`ACCOUNT_REGISTRATION`, `DATA_PROCESSING`).
  - Dispatches `NEW_STUDENT_REGISTRATION` notification to the school's `adminId`.
  - Login returns the student's `school` object so the Student Dashboard immediately has verified school context.

### 11.2 Prisma Migration
Migration: `backend/prisma/migrations/20261224190000_add_student_dashboard_modules/migration.sql`
- Extended: `StudentProfile` (bio, city, username, visibility scopes, notification preferences), `LearningActivity`, `LearningSubmission`.
- Added: `StudentInterest`, `StudentSkill`, `StudentProject`, `SocialPost`, `SocialComment`, `SocialReaction`, `SocialFollow`, `SavedPost`, `ContentReport`, `Conversation`, `ConversationMember`, `Message`, `UserBlock`, `QuizAttempt`, `LeaderboardPointTransaction`, `SpecialExperience`, `SpecialExperienceParticipation`.

### 11.3 All 13 Student Dashboard Modules (`/api/v1/student-portal/*`)
1. **Home** (`/home`) — live welcome, assignments, events, club activities, competitions, achievements, targeted announcements, recommended clubs, earned points.
2. **My Profile** (`/profile`) — read-only official school identity; editable personal bio, username, city, interests, self-declared skills (`isVerified: false`).
3. **Social Feed** (`/feed`) — `FOR_YOU`, `SCHOOL`, `FOLLOWING`, `SAVED`, likes, comments, saves, follows, content reporting, author-only edit/delete.
4. **Explore** (`/explore`) — privacy-safe discovery of students, schools, clubs, and public/school projects (never exposes phone/email/parent info).
5. **Messages** (`/messages/*`) — child-safe conversations restricted to approved peers/teachers inside the same school, with blocking.
6. **Communities** (`/communities`) — integrated with `SchoolClub`, `ClubMembership`, `ClubActivity` with class eligibility and capacity checks.
7. **Competition Arena** (`/competitions`) — integrated with `Competition`, `CompetitionParticipation`, `CompetitionTeam`, read-only official `CompetitionResult`.
8. **Talent Passport** (`/passport/*`, `/profile`) — skills, projects, evidence-backed achievements (`PENDING` until authorised verification), official certificates.
9. **Learning Hub** (`/learning`) — teacher-created activities, assignments, quizzes with backend attempt limits and deadline validation.
10. **Events** (`/events`) — integrated with `SchoolEvent` and `EventRegistration`, capacity/deadline/duplicate enforcement.
11. **Leaderboard** (`/leaderboard`) — strictly server-derived from `LeaderboardPointTransaction` (`SCHOOL`, `OVERALL`, `MONTHLY`).
12. **Special Experiences** (`/experiences`) — all 4 distinct formats (`CLASSMATE_MYSTERY`, `FUTURE_ME_SIMULATOR`, `IMPOSSIBLE_CLASSROOM`, `WHAT_IF_ARENA`) with honest empty states until published.
13. **Settings** (`/settings`) — privacy scopes, notification toggles, password change, active session revocation, read-only school identity & consent records.



---

## 12. Implemented Teacher Dashboard Architecture (December 2026)

### 12.1 Security & Authorization (`TeacherGuard` & `TeacherScopeService`)
- `TeacherGuard` (`backend/src/modules/teacher-portal/teacher.guard.ts`) enforces:
  1. Authenticated `req.user.role === UserRole.TEACHER`.
  2. Resolves `TeacherProfile` + `School` strictly from PostgreSQL (`userId`). Never trusts client-supplied `teacherId` or `schoolId`.
  3. Requires `teacher.status === TeacherStatus.APPROVED`, `teacher.isActiveInSchool === true`, and `school.status === SchoolStatus.APPROVED`.
- `TeacherScopeService` (`backend/src/modules/teacher-portal/services/teacher-scope.service.ts`) is the single source of truth for:
  - Resolving active `TeacherSchoolAssignment` rows (`isActive: true`).
  - Scoping every student list/profile query strictly to approved, active students inside the teacher's assigned classes/sections (omitting `parentName`, `parentContact`, `mobileNumber`, `email`, and `dateOfBirth`).
  - Verifying `LearningActivity` ownership (`teacherId === teacher.id`) and `SchoolClub` coordinator assignment (`coordinatorId === teacher.id`).
- `auth.service.ts` integration:
  - Teacher registration matches `SchoolReferenceTeacher` strictly by `employeeId + email` (never school code alone) and dispatches `NEW_TEACHER_REGISTRATION` notification to the school's `adminId`.
  - Teacher login verifies `APPROVED` status, `isActiveInSchool === true`, and approved school status, and returns the teacher's verified `school` context.
- `storage.controller.ts` & `storage.service.ts` integration:
  - Approved teachers can upload `LEARNING_CONTENT`, `ASSIGNMENT_ATTACHMENT`, `CLUB_ACTIVITY_ATTACHMENT`, and `ANNOUNCEMENT_ATTACHMENT` files.
  - Authorized downloads verify school scoping, activity ownership (for student submissions), and class/section eligibility (for students downloading teacher resources).

### 12.2 Prisma Schema Extensions & Migration
Migration: `backend/prisma/migrations/20261225101500_add_teacher_dashboard_modules/migration.sql`
- Extended enums: `FileCategory`, `LearningActivityType` (`MATERIAL`), `LearningActivityStatus` (`DRAFT`, `PUBLISHED`, `SCHEDULED`, `EVALUATED`, `RESULTS_RELEASED`), `LearningSubmissionStatus` (`LATE`, `RETURNED`).
- Added enums: `QuizQuestionType`, `QuizResultReleasePolicy`, `LateSubmissionPolicy`, `CompetitionRecommendationStatus`.
- Extended models: `TeacherProfile` (notification & privacy preferences, `bio`), `ClubActivity` (`startTime`, `endTime`, `targetParticipants`, `attachmentFileIds`), `ClubAttendance` (`recordedById`), `LearningActivity` (content metadata, marks, duration, submission & late policies, randomization, result release settings), `LearningSubmission` (`isLate`, `attemptNumber`, `evaluatedById`, `evaluatedAt`), `QuizAttempt` (`questionOrder`, `autoScore`, `manualScore`, `maxPossibleScore`, `status`, `expiresAt`, `evaluatedById`, `evaluatedAt`).
- Added models: `LearningSubmissionReview`, `QuizQuestion`, `QuizAttemptReview`, `CompetitionRecommendation`, `TeacherProgressObservation`.

### 12.3 All 13 Teacher Dashboard Modules (`/api/v1/teacher-portal/*`)
1. **Dashboard** (`/dashboard`) — live PostgreSQL KPIs, assigned classes preview, pending work, upcoming club activities, recent student activity feed.
2. **My Classes** (`/classes`, `/classes/:assignmentId`) — School Admin assigned classes/sections/subjects, class rosters (privacy-safe), activities, historical assignment count.
3. **Student Profiles** (`/students`, `/students/:studentId`, `/students/:studentId/observations`) — assigned students only, respects student visibility settings, omits parent contact details, supports guidance observations.
4. **Announcements** (`/announcements/*`) — shared `SchoolAnnouncement`, restricted strictly to assigned `CLASS`/`SECTION` audiences with deduplicated notification delivery.
5. **Learning Content** (`/learning-content/*`) — shared `LearningActivity` (`MATERIAL`), supports file upload or URL; syncs live to Student Learning Hub.
6. **Assignments** (`/assignments/*`) — full lifecycle, submissions list, evaluation with `maxMarks` validation, immutable `LearningSubmissionReview` history, feedback release, return for resubmission.
7. **Quiz Manager** (`/quizzes/*`) — 5 question types (`MULTIPLE_CHOICE`, `MULTIPLE_SELECT`, `TRUE_FALSE`, `SHORT_ANSWER`, `LONG_ANSWER`), server-side objective auto-scoring (`TeacherQuizzesService.scoreObjectiveAnswers`), subjective review via `QuizAttemptReview`, attempt limits, answer-key protection before release.
8. **Club Management** (`/clubs/*`) — coordinator-assigned clubs, members, activity scheduling with notifications, `ClubAttendance` recording.
9. **Competition Support** (`/competitions/*`) — published competitions, read-only official results, student recommendations (`CompetitionRecommendation`) synced to student view.
10. **Student Progress** (`/progress`) — live calculations documented in API response (`completedAssignments / eligibleAssignments * 100`, `mean(attempt.score / attempt.maxPossibleScore * 100)`).
11. **Achievement Verification** (`/achievements/*`) — scoped to assigned students, blocks overriding `EXTERNAL_ORGANISER` and self-verification, preserves `AchievementVerification` history.
12. **Reports** (`/reports/:type`, `/reports/:type/export`) — 8 live server-aggregated reports with CSV, XLSX (`exceljs`), and pure-JS PDF exports.
13. **Settings** (`/settings/*`) — read-only official association, editable bio/contact/notification/privacy preferences, Argon2id password change, active session revocation.

### 12.4 Test Infrastructure Fix
- Fixed pre-existing import-order bug in `backend/test/utils/create-test-app.ts`: `resolveSafeTestDatabaseUrl()` and `process.env.DATABASE_URL` override now run **before** importing `AppModule` so `ConfigModule.forRoot()` always binds E2E tests strictly to the isolated `*_test` database (and overrides `ConfigService` explicitly inside the testing module).
- Replaced ESM-incompatible `pdfkit` import in `TeacherReportsService` with a zero-dependency pure-JS PDF builder matching `school-admin/services/reports.service.ts` so Jest CommonJS E2E runs cleanly.
