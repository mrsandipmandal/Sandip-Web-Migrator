---
name: sandip-web-migrator
description: Automate end-to-end, module-by-module migration of legacy web applications (e.g., procedural PHP + MySQL) to modern frameworks (e.g., Laravel, Next.js) using Playwright E2E baselines, a 5-retry self-healing loop, and Git checkpoints.
---

# Sandip Web Migrator — Master SOP

Execute every migration in **four strict sequential phases**. Never perform a big-bang rewrite; migrate **one module at a time** and verify each module with Playwright before committing.

## Startup & State Resume Rule

1. Check if `migration_state.json` exists in the workspace root (must conform to `schemas/migration_state.schema.json`).
2. **If `migration_state.json` exists:**
   - Read `current_phase` and `modules`.
   - If `current_phase == "blocked"`, stop and direct the user to `ERROR_REPORT.md`.
   - Otherwise, resume directly from `current_phase` and the first module whose `status` is not `"committed"`.
3. **If `migration_state.json` does not exist:** Start at **Phase 1**.

---

## Phase 1: Discovery & Blueprinting

1. Scan the legacy codebase directory and inspect the database schema (via Database MCP or read-only SQL inspection).
2. Generate `MIGRATION_PLAN.md` using `templates/MIGRATION_PLAN.template.md`:
   - Document entry points, routes, auth mechanism, DB tables, third-party integrations, and dependency-ordered modules.
   - Flag critical-path risks (payment gateways, cron jobs, destructive schema changes) for human review.
3. Initialize `migration_state.json` with `current_phase: "discovery"` and all modules set to `status: "pending"` and `retry_count: 0`.
4. **Hard Constraint:** Do **not** write any target framework code during Phase 1. Wait for user confirmation of `MIGRATION_PLAN.md` before advancing to Phase 2 (unless running in autonomous/non-interactive mode).

---

## Phase 2: Baseline E2E Test Generation

1. Update `current_phase` in `migration_state.json` to `"baseline_e2e"`.
2. Copy `templates/playwright.config.template.ts` to `playwright.config.ts` if not present.
3. Start the legacy application server at `legacy_url` (e.g., `http://localhost:8000`).
4. Read `references/e2e-testing-standards.md` and write Playwright E2E specs (`tests/e2e/<module>.spec.ts`) covering all core user flows (auth, CRUD, validation, redirects).
5. Run the Playwright suite against `legacy_url`.
   - **Gate:** Every baseline test must pass against the legacy app before proceeding to Phase 3.

---

## Phase 3: Module-by-Module Migration

1. Update `current_phase` in `migration_state.json` to `"migrating"`.
2. Select the lowest-`priority` module with `status: "pending"` (or resume an `"in_progress"` module).
3. Load the matching framework guide from `references/` (e.g., `references/php-to-laravel.md` or `references/php-to-nextjs.md`).
4. Set the active module's `status` to `"in_progress"` in `migration_state.json`.
5. Generate migrations, models, controllers/handlers, routes, validation, and views/components for **only the active module**.
   - **Guardrail:** Never modify files for future `pending` modules.

---

## Phase 4: Verification, Self-Healing & Checkpoint

1. Start/reload the target application server at `target_url` (e.g., `http://localhost:8001`).
2. Run the active module's `e2e_spec` with `BASE_URL=<target_url>`.
3. **On Failure — Self-Healing Loop (`references/self-healing-rules.md`):**
   - Check `retry_count` in `migration_state.json`.
   - If `retry_count >= 5`:
     1. Set module `status` to `"blocked"` and `current_phase` to `"blocked"`.
     2. Write `ERROR_REPORT.md` from `templates/ERROR_REPORT.template.md`.
     3. Stop and ask the user for intervention.
   - Otherwise:
     1. Inspect Playwright trace/output, browser console/network errors, and target server logs.
     2. Apply a minimal, targeted fix to the target application code.
     3. Increment `retry_count` in `migration_state.json` and re-run the spec.
4. **On Pass — Git Checkpoint:**
   - Update the module's `status` to `"committed"` and reset `retry_count` to `0`.
   - Run:
     ```bash
     git add .
     git commit -m "migrate(<module_name>): verified via E2E"
     ```
   - Record the new commit hash in `last_checkpoint_commit`.
   - If any `pending` modules remain, return to **Phase 3** for the next module. Otherwise, set `current_phase` to `"completed"` and summarize the migration.
