# E2E Testing Standards (Playwright Baseline Suite)

Baseline Playwright tests written in **Phase 2** are the behavioral contract between the legacy application and the migrated target application. Follow these rules so the exact same spec files run cleanly against both `legacy_url` and `target_url`.

---

## 1. Framework-Agnostic Selectors & URLs

- **Use `baseURL`:** Always use relative paths or `page.goto('/login')`? Wait — legacy PHP apps often use `/login.php` while Laravel uses `/login`.
  - **Best Practice:** Navigate via user-visible links/buttons from `/` where possible, OR parameterize route paths in a small `routes` helper keyed by `process.env.TARGET_STACK` (defaulting to legacy `.php` paths when `BASE_URL` points to `legacy_url`).
- **Resilient Locators:** Prefer `getByRole()`, `getByLabel()`, `getByPlaceholder()`, and `getByText()` over CSS class selectors (`.btn-primary`) or XPath.
- **No Arbitrary Sleeps:** Never use `page.waitForTimeout(...)`. Use `await expect(locator).toBeVisible()` or `await page.waitForURL(...)`.

## 2. Test Isolation & Determinism

- Each spec file maps 1-to-1 to a module in `migration_state.json` (e.g., `tests/e2e/auth.spec.ts`, `tests/e2e/items.spec.ts`).
- Tests must be **idempotent**: if a test creates a record (e.g., `"Test Widget"`), it should use a unique suffix or clean up after itself so repeated runs (during the 5-retry self-healing loop) do not fail due to stale state.
- Never hardcode database auto-increment IDs (`/items/1/edit`) in tests; locate the row by its text and click its `Edit` / `Delete` action.

## 3. Required Coverage per Module

- **Authentication (`auth.spec.ts`):**
  1. Unauthenticated access to protected page redirects to login.
  2. Invalid credentials show an error message and stay on login.
  3. Valid credentials log in and redirect to the main list/dashboard.
  4. Logout terminates the session and blocks subsequent protected access.
- **CRUD Modules (`items.spec.ts`):**
  1. **List (Read):** Seeded items render in the table/list.
  2. **Create:** Submitting valid form adds item and displays it in the list; empty required fields show validation feedback.
  3. **Update:** Editing an existing item persists the updated title/description.
  4. **Delete:** Deleting an item removes it from the list and persists across reload.
