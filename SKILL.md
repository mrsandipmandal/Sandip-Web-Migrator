---
name: sandip-web-migrator
description: Automate end-to-end, non-destructive, module-by-module migration of legacy web applications to modern frameworks (Laravel, Next.js) using a separate output directory, Playwright E2E baselines, differential testing, a 5-retry repair engine, Git checkpoints, and a pre-delivery security gate.
---

# Sandip Web Migrator — Master SOP (v2.0)

Execute every migration into a **separate output directory** (`<source>-migrated/` or `--output <path>`). Never modify the original legacy codebase. Migrate in dependency-ordered waves—**one module at a time**—and never mark a migration `completed` without passing tests and the Pre-Delivery Security Gate.

## Startup & State Resume Rule

1. Check if `migration_state.json` exists in the output directory (must conform to `schemas/migration_state.schema.json`).
2. **If `migration_state.json` exists:**
   - Read `current_phase` and `modules`.
   - If `current_phase == "blocked"`, stop and direct the user to `ERROR_REPORT.md` or `SECURITY_REPORT.md`.
   - Otherwise, resume directly from `current_phase` and the first module whose `status` is not `"committed"`.
3. **If `migration_state.json` does not exist:** Start at **Phase 1** (or run `swm migrate <source> --output <dir>`).

---

## Phase 1: Discovery & Blueprinting

1. Scan the legacy codebase and inspect the database schema (read-only via Database MCP, `swm_discover`, or SQL inspection).
2. Extract micro-details (`MIGRATION_MEMORY.json` conforming to `schemas/migration_memory.schema.json`): SQL `LIMIT 1` / `ORDER BY` / `FIND_IN_SET`, `stat=0` active polarity, `md5`/`mpass`/Captcha, sharded `YYYY` tables, Tax/TDS formulas, Drive/local assets, and companion (`_edit`, `_print`, `_xl`) pages.
3. Build the dependency graph and **Feature Traceability Matrix**, and generate `MIGRATION_PLAN.md` using `templates/MIGRATION_PLAN.template.md`.
   - Confirm UI template selection (`--ui bootstrap | tailwind | custom --template-dir <path> | legacy-parity`).
   - Flag critical-path risks (payment gateways, cron jobs, stored procedures/triggers, weak MD5/SHA1 auth, destructive schema changes) for human approval.
4. Initialize `migration_state.json` (and `MIGRATION_MEMORY.json`) in the **output directory** with `current_phase: "discovery"`, `modules` set to `status: "pending"` and `retry_count: 0`.
5. **Hard Constraint:** Do **not** write target code before confirming `MIGRATION_PLAN.md` (unless running in autonomous mode).

---

## Phase 2: Baseline E2E Test Generation

1. Update `current_phase` in `migration_state.json` to `"baseline_e2e"`.
2. Copy `templates/playwright.config.template.ts` to `playwright.config.ts` if absent.
3. Serve the legacy application at `legacy_url` (e.g., `http://localhost:8000`).
4. Follow `references/e2e-testing-standards.md` to write Playwright specs (`tests/e2e/<module>.spec.ts`) covering auth, CRUD, validation, and redirects.
5. **Gate:** Every baseline test must pass against `legacy_url` before Phase 3 begins.

---

## Phase 3: Wave & Module-by-Module Migration

1. Update `current_phase` in `migration_state.json` to `"migrating"`.
2. Select the lowest-`priority` module with `status: "pending"` (or resume `"in_progress"`).
3. Load `MIGRATION_MEMORY.json` and the matching framework guide from `references/` (e.g., `references/php-to-laravel.md` or `references/php-to-nextjs.md`), and ensure the chosen `ui_theme` (`bootstrap`, `tailwind`, `custom`, or `legacy-parity`) is applied consistently.
4. Set the active module's `status` to `"in_progress"` and generate migrations, models, controllers, routes, validation, and views **only for the active module** inside the output directory.
   - For large apps, parallel agents may work only on independent dependency branches via isolated Git worktrees (`strangler/worktrees.sh`) with strict file ownership.

---

## Phase 4: Verification, Self-Healing & Git Checkpoint

1. Serve the target application at `target_url` (e.g., `http://localhost:8001`).
2. Run the active module's `e2e_spec` with `BASE_URL=<target_url>`, target unit/integration tests, `swm diff-test` (with side-effect guard), and `swm parity-audit --source <source> --dir <output_dir>` to ensure exact SQL (`LIMIT 1`, `ORDER BY`, `FIND_IN_SET`), Edit/Print/Export companion coverage, and sidebar parity.
3. **On Failure — Repair Engine (`references/self-healing-rules.md`):**
   - Check `retry_count` in `migration_state.json`. If `retry_count >= 5`:
     1. Set module `status` to `"blocked"` and `current_phase` to `"blocked"`.
     2. Write `ERROR_REPORT.md` from `templates/ERROR_REPORT.template.md` and halt for human review.
   - Otherwise: gather trace, console/network, and server logs; apply a minimal safe fix (prompting approval for critical/destructive changes); increment `retry_count`; re-run failing + regression tests.
   - Use `swm repair --rollback` to revert to `last_checkpoint_commit` if a repair introduces regressions.
4. **On Pass — Git Checkpoint:**
   - Update module `status` to `"committed"`, reset `retry_count` to `0`, and mark its `traceability` entries `verified: true`.
   - Commit inside the output directory: `git add . && git commit -m "migrate(<module_name>): verified via E2E"`, and update `last_checkpoint_commit`.

---

## Phase 5: Pre-Delivery Test, Security Gate & Final Handover

Before returning the final migrated application path:
1. Run the **full regression test suite** (`php artisan test` / `npm test` + all Playwright E2E specs + `swm diff-test` + `swm parity-audit --source <source> --dir <output_dir>`).
2. Run the **Security & Vulnerability Audit** (`swm repair --verify`): `composer audit` / `npm audit` + static checks for secrets, SQLi, XSS, CSRF, weak crypto, IDOR, and `APP_DEBUG=false`. Generate `SECURITY_REPORT.md`.
3. Generate `README.md` (Local + Production Server Runbook) and `MIGRATION_REPORT.md` (Completeness Score, Traceability Matrix, Missing Features, Pending Manual Tasks).
4. **Honest Completion Status:**
   - All tests pass, 0 Critical/High security findings, and all modules committed -> set `current_phase` to `"completed"`.
   - Any non-blocking failure, missing feature, or unresolved Critical/High finding -> set `current_phase` to `"completed_with_issues"` (never claim `"completed"`).
