# Migration Plan: {{PROJECT_NAME}}

- **Source Stack:** `{{SOURCE_STACK}}`
- **Target Stack:** `{{TARGET_STACK}}`
- **UI Theme / Template:** `{{UI_THEME}}` (`bootstrap` | `tailwind` | `custom` | `legacy-parity`)
- **Micro-Detail Memory:** `MIGRATION_MEMORY.json` (SQL `LIMIT`/`ORDER`, `stat=0` polarity, `mpass`/MD5 auth, Drive/local assets, TDS/GST formulas)
- **Legacy URL:** `{{LEGACY_URL}}`
- **Target URL:** `{{TARGET_URL}}`
- **Generated At:** `{{TIMESTAMP}}`

---

## 1. Legacy Application Overview

- **Entry Points:**
  - `index.php` — ...
- **Authentication Mechanism:**
  - Session-based / Cookie-based / Token-based (`$_SESSION`, hashing algorithm, etc.)
- **Third-Party Integrations & External Services:**
  - None / List APIs, payment gateways, mailers, cron jobs

---

## 2. Database Schema Summary

| Table | Primary Key | Foreign Keys | Notes / Special Constraints |
| :--- | :--- | :--- | :--- |
| `users` | `id` | — | ... |
| `items` | `id` | `user_id -> users.id` | ... |

---

## 3. Route & Page Inventory

| Legacy File / Route | HTTP Methods | Auth Required | Purpose | Target Route / Controller |
| :--- | :--- | :--- | :--- | :--- |
| `/login.php` | GET, POST | No | User sign-in | `GET/POST /login` (`AuthController`) |
| `/index.php` | GET | Yes | List items | `GET /items` (`ItemController@index`) |

---

## 4. Dependency-Ordered Migration Modules

Modules must be migrated strictly one at a time in priority order:

1. **`database` (Priority 1)**
   - **Legacy Files:** `schema.sql`, `db.php`
   - **DB Tables:** All tables
   - **E2E Spec:** N/A (verified via schema & seed check + downstream specs)
2. **`auth` (Priority 2)**
   - **Legacy Files:** `login.php`, `logout.php`, `register.php`
   - **DB Tables:** `users`
   - **E2E Spec:** `tests/e2e/auth.spec.ts`
3. **`items` (Priority 3)**
   - **Legacy Files:** `index.php`, `create.php`, `edit.php`, `delete.php`
   - **DB Tables:** `items`
   - **E2E Spec:** `tests/e2e/items.spec.ts`

---

## 5. Human-in-the-Loop Risk Flags

- [ ] Payment gateways / billing flows
- [ ] Cron jobs / background workers
- [ ] Destructive schema changes or data backfills
- [ ] Non-standard cryptography or legacy password hashing

> **Approval:** Confirm this plan before proceeding to **Phase 2: Baseline E2E Test Generation**.
