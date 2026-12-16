# Conversion Rules: Legacy Procedural PHP + MySQL -> Laravel 11

Use these rules during **Phase 3 (Module-by-Module Migration)** when `target_stack` is `laravel-11` (or `laravel-*`).

---

## 1. Database & Eloquent Models

- **Migrations:** Translate every `CREATE TABLE` in `schema.sql` or legacy DB into a timestamped Laravel migration (`database/migrations/`).
  - Preserve column names, nullability, defaults, unique constraints, and foreign keys (`->constrained()->cascadeOnDelete()`).
  - Keep `timestamps()` if the legacy table has `created_at`/`updated_at`; otherwise set `public $timestamps = false;` on the Model.
- **Models (`app/Models/`):**
  - Replace raw `mysqli_*` or `PDO` queries with Eloquent Models and relationships (`hasMany`, `belongsTo`).
  - Define `$fillable` explicitly on every model; never use `$guarded = []` on user-facing models.
- **Seeders (`database/seeders/`):**
  - Convert legacy seed SQL into `DatabaseSeeder` / model seeders so the target app starts with identical test data for E2E verification.

## 2. Authentication & Sessions

- **Password Hashing:**
  - Legacy apps often use `md5()`, `sha1()`, or plaintext. Migrate to `Hash::make()` (bcrypt/argon2) in seeders and registration.
  - If existing legacy hashes must remain compatible during cutover, implement a custom login check that verifies legacy MD5/SHA1 once and transparently rehashes with `Hash::make()`.
- **Session & Guards:**
  - Replace `session_start()` and `$_SESSION['user_id']` checks with `Auth::attempt()`, `Auth::logout()`, and `auth` middleware on protected routes.
  - Regenerate the session on login (`$request->session()->regenerate()`) and invalidate on logout (`$request->session()->invalidate(); $request->session()->regenerateToken();`).

## 3. Routing, Controllers & Requests

- **Routes (`routes/web.php`):**
  - Map legacy `.php` entry points to clean RESTful routes (e.g., `login.php` -> `GET/POST /login`, `index.php` -> `GET /items`, `create.php` -> `GET/POST /items/create`, `edit.php` -> `GET/POST /items/{item}/edit`, `delete.php` -> `DELETE /items/{item}`).
  - Wrap authenticated routes in `Route::middleware('auth')->group(...)`.
- **Controllers (`app/Http/Controllers/`):**
  - Keep controllers thin: validate via Form Request classes (`app/Http/Requests/`) or `$request->validate(...)`, perform Eloquent operations, and return `view(...)` or `redirect()->route(...)->with('status', ...)`.
- **Ownership & Authorization:**
  - If legacy queries filter by `WHERE id = ? AND user_id = ?`, enforce authorization in Laravel via Policies or `abort_if($item->user_id !== Auth::id(), 403);`.

## 4. Blade Views & Security Upgrades

- **Templates (`resources/views/`):**
  - Extract shared HTML headers/footers into `layouts/app.blade.php` using `@yield('content')`.
  - Use `{{ $var }}` for all output (automatic XSS escaping). Never use `{!! $var !!}` for user-supplied data.
- **CSRF & Method Spoofing:**
  - Add `@csrf` to every `<form method="POST">`.
  - Use `@method('PUT')` / `@method('DELETE')` for update and destroy forms, or support matching `POST` routes if E2E selectors/forms expect standard form submission.
- **Validation Feedback:**
  - Display `@error('field')` or `$errors->all()` clearly so baseline E2E tests checking validation errors pass without brittle selectors.

## 5. Environment & Configuration

- Move all hardcoded DB credentials, app URLs, and API keys into `.env` and `config/`.
- Never commit `.env` with production secrets; keep `.env.example` up to date.

## 6. SQL Query, Sidebar Menu & Feature Parity Rules (Zero-Gap Mandate)

Never simplify legacy pages into "create + basic list" stubs or guess query clauses:
- **Exact `LIMIT` Parity:** Always inspect legacy `LIMIT` (`limit 1` / `search_custom(..., 'limit 1', ...)` -> `->first()`). Never widen a single-row ticker or latest-item query into `->get()`.
- **Exact `ORDER BY` Parity:** Preserve FIFO vs LIFO ordering (e.g., pending admin queues ordered `ASC` by date/id vs news/history ordered `DESC`).
- **Exact `WHERE` & Operator Precedence:** Preserve parenthesized `AND`/`OR` groupings, `FIND_IN_SET(...)` visibility checks, dual `stat`+`actnum` flags, and `eby`/`cspid` filters.
- **Dynamic Sidebar (`main_menu`) Parity:** Do not duplicate hardcoded sidebar links underneath `Dynamic Menu (Role-Assigned)`, and keep parent dropdowns collapsed unless a child route matches the current URL.
- **Full Companion Page Coverage:** Every legacy `*_edit.php`/`*_edt.php`, `*_print.php`/`*_prnt.php`, `*_xl.php`/`_export.php`, date-range/status filter, image preview modal, marquee ticker, and pagination control MUST have a complete migrated counterpart.
- **Run `parity-audit` Before Completion:** Execute `sandip-web-migrator parity-audit --source <src> --dir <target>` alongside `diff-test` against real imported data before marking any module `committed` or `completed`.
