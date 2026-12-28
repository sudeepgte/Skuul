# Skiilskuul Learning Hub — Regression Test Report

**Date:** 2026-12-28  
**Command Executed:** `npm test` in `backend/`

## Summary
- **Test Suites:** **17 passed, 17 total**
- **Tests:** **76 passed, 76 total**
- **Failures:** **0**
- **Duration:** `105.014 s`

## Passing Suites
1. `src/modules/learning-hub/learning-hub.spec.ts` (12/12 — catalog eligibility, review remarks, video validation, key stripping, expired timer rejection, server scoring, pathway quiz gate, project ownership, PDF magic-byte check, unpublished file access denial)
2. `src/modules/teacher-portal/teacher-portal.security.spec.ts`
3. `src/modules/school-admin/school-admin.security.spec.ts`
4. `src/modules/super-admin/super-admin.guard.spec.ts`
5. `src/modules/auth/auth.controller.spec.ts`
6. `src/modules/auth/auth.service.spec.ts`
7. `src/modules/auth/password.service.spec.ts`
8. `src/modules/auth/token.service.spec.ts`
9. `src/modules/auth/guards/jwt-auth.guard.spec.ts`
10. `src/modules/email/email.service.spec.ts`
11. `src/modules/health/health.controller.spec.ts`
12. `src/modules/health/health.service.spec.ts`
13. `src/common/filters/all-exceptions.filter.spec.ts`
14. `src/common/middleware/http-logging.middleware.spec.ts`
15. `src/common/logging/sanitize-url.util.spec.ts`
16. `src/common/pipes/validation.pipe.spec.ts`
17. `src/config/env.validation.spec.ts`

## Notes
- Jest noted: `"A worker process has failed to exit gracefully and has been force exited"` (pre-existing teardown timer notice; zero test failures).
- No unrelated modules were modified or broken.
- All 5 QA deliverables generated under `QA/`.
