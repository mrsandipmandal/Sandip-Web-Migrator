# Self-Healing Debug Loop Rules

When a module's Playwright E2E test fails during **Phase 4**, follow this bounded diagnostic and patching protocol.

---

## 1. Hard Retry Limit

- Maximum **5 retries** per module (`retry_count` in `migration_state.json`).
- Before each fix attempt, check `retry_count`. If `retry_count >= 5`:
  1. Set the module's `status` to `"blocked"` and `current_phase` to `"blocked"` in `migration_state.json`.
  2. Generate `ERROR_REPORT.md` using `templates/ERROR_REPORT.template.md` with all captured evidence.
  3. **Stop immediately** and request human intervention. Never exceed 5 retries.

## 2. Diagnostic Evidence Collection (On Every Failure)

Before editing any code, gather all 4 signals:
1. **Playwright Error & Trace:** Read the failing assertion, expected vs. received value, and line number.
2. **Browser Console & Network:** Check for 4xx/5xx responses, CSRF token mismatches (`419 Page Expired`), or unhandled JS errors.
3. **Target Server Logs:** Read `storage/logs/laravel.log` (for Laravel) or Next.js/server stdout/stderr.
4. **Database State:** Verify migrations ran and seed data exists if a 404/empty list occurred.

## 3. Targeted Patching Rules

- **Fix the Target App, Not the Contract:** Do **not** weaken or delete assertions in the baseline E2E test to make a broken migration pass. Only update a route/selector mapping in the test if it was a legacy-only URL artifact (e.g., `.php` extension).
- **Minimal Diffs:** Change only the files belonging to the active module (`routes`, `controller`, `request`, `view`, `migration`).
- **Clear Caches When Needed:** After route, config, or view changes in Laravel, run `php artisan optimize:clear` before re-running Playwright.
- **State Update:** Increment `retry_count` in `migration_state.json` after each failed run and re-run only the active module's `e2e_spec`.
