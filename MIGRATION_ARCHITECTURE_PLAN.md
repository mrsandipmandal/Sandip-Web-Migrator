# Sandip Web Migrator — Final Implementation Architecture Plan (v2.0)

**Project Name:** `sandip-web-migrator` (CLI alias: `swm`)  
**Type:** AI Agent Skill + MCP Server Integration + Zero-Dependency npm CLI  
**Goal:** Automate end-to-end migration of legacy web applications (e.g., procedural PHP + MySQL) to modern stacks (e.g., Laravel 13 + React + MySQL, Next.js) using a **non-destructive, dependency-aware Hybrid Incremental architecture**, backed by **Differential/E2E Testing**, an **Adaptive Repair Engine**, and a **Pre-Delivery Test & Security Gate**.

---

## 1. Agreed Architectural Decisions

| Area | Decision | Rationale |
| :--- | :--- | :--- |
| **1. Migration Strategy** | **Hybrid Incremental (Default) + Optional Strangler (`--strategy strangler`)** | Works cleanly on any project size; Strangler proxy mode is available for zero-downtime large production cutovers. |
| **2. Repair Autonomy** | **Safe Changes Automatic, Critical Changes Require Approval** | Routes, views, and validation fixes run automatically; destructive DB changes, auth logic, and payment flows require human approval. |
| **3. Output Directory** | **Separate Directory (`<source>-migrated/`) + `--output <path>`** | The original legacy codebase is **never** modified in place. |
| **4. Database Migration** | **User-Selectable (`--db-mode schema-only \| schema-and-data`)** | Defaults to `schema-only` + seeders; supports batch data migration with row-count and checksum verification. |
| **5. Parallel Agents** | **Adaptive Parallel Agents** | Small/medium apps run 1–2 sequential agents; large apps use dependency-ordered waves with isolated Git worktrees and strict file ownership. |
| **6. Output Runbook** | **Auto-Generated `README.md` (Local + Server Ready)** | Every migrated app includes exact instructions for local dev and production server deployment. |
| **7. Pre-Delivery Gate** | **Full Test Suite + Security Vulnerability Audit (`SECURITY_REPORT.md`)** | No migration is marked `Completed` unless tests pass and Critical/High vulnerabilities are resolved or explicitly flagged. |

---

## 2. Final Output Contract

### Directory Layout
When migrating `/path/to/legacy-php-app/` (without `--output`), the migrator creates a sibling directory:

```text
/path/to/
├── legacy-php-app/                  # Original project (UNTOUCHED)
└── legacy-php-app-migrated/         # Migrated application
    ├── app/
    ├── config/
    ├── database/
    ├── resources/
    ├── routes/
    ├── tests/
    ├── .env.example
    ├── README.md                    # Local + Production Server Runbook
    ├── MIGRATION_REPORT.md          # Completeness Score, Traceability Matrix & Manual Tasks
    └── SECURITY_REPORT.md           # Dependency CVE + SAST + Config Audit Report
```

### CLI & MCP Completion Output
Upon completion (or halt), both the CLI and MCP tool emit a structured summary:
- **Source Project Path** & **Migrated Project Path**
- **Migration Status:** `Completed` | `Completed with Issues` | `Blocked`
- **Total / Successful / Failed Modules** & **Completeness Score (%)**
- **Missing Features & Pending Manual Tasks**
- **Test Results** (Unit, Integration, Playwright E2E, Differential)
- **Security Report Summary** (Critical / High / Medium / Low counts)
- **How to Run the New Application** (quick-start commands)

> **Honest Completion Rule:** A project is **never** marked `Completed` if any required feature is missing, any test fails, or any Critical/High security vulnerability remains unresolved. It is marked `Completed with Issues` with actionable remediation steps.

---

## 3. Hybrid Incremental Migration Architecture

Large applications are migrated in **5 Dependency-Ordered Waves** rather than raw file-by-file conversion:

```mermaid
flowchart TD
    A["Original App (Code + DB + APIs)"] --> B["Deep Discovery & Dependency Graph"]
    B --> C["Wave 1: Foundation, Config & Database"]
    C --> D["Wave 2: Authentication & Authorization"]
    D --> E["Wave 3: Backend, APIs & Business Logic"]
    E --> F["Wave 4: Frontend, UI & Integrations"]
    F --> G["Wave 5: E2E, Differential, Security & Repair"]
    G --> H["Verified Migrated Application"]
```

### Adaptive Parallel Agents & File Ownership
- **Small/Medium Apps (< ~30 files):** Sequential wave execution by 1–2 agents to avoid coordination overhead.
- **Large Apps (30+ files):** Specialist agents (`Discovery`, `Database`, `Backend`, `Frontend`, `API`, `Testing`, `Security`, `Repair`, `Review`) run in parallel **only within independent dependency branches**, using isolated Git worktrees and strict per-module file ownership.

### Optional Strangler Mode (`--strategy strangler`)
For large live systems, generates a reverse-proxy routing manifest (Nginx/Caddy) so verified modules route to the new application while unverified modules (e.g., legacy payment callbacks) temporarily fall back to the legacy server.

---

## 4. Migration Verification, Repair & Self-Healing Engine

### Repair Workflow
1. **Detect Missing Functionality:** Compare Source vs. Target using the **Feature Traceability Matrix** (routes, APIs, DB queries, UI forms, business rules).
2. **Root Cause Analysis:** Classify failure (missing dependency, unsupported syntax, logic mismatch, or config/env error).
3. **Targeted Patch:** Apply minimal fix (auto-apply safe fixes; prompt approval for critical/destructive changes).
4. **Re-Test & Regression Check:** Run failing tests **plus** all previously passing module tests to ensure zero regressions.
5. **Checkpoint or Rollback:** Commit on pass (`git commit`); rollback to `last_checkpoint_commit` on failure.
6. **Hard Retry Limit:** Maximum **5 automatic repair attempts** per module. If still failing, mark `blocked` / `Completed with Issues` and generate `ERROR_REPORT.md`.

### CLI Commands (`sandip-web-migrator` / `swm`)

| Command | Purpose |
| :--- | :--- |
| `sandip-web-migrator init` | Install skill & MCP assets into project |
| `sandip-web-migrator migrate <src> [--output <dir>]` | Run 5-wave migration into separate output directory |
| `sandip-web-migrator repair` | Detect and repair all missing/failing items |
| `sandip-web-migrator repair --module <name>` | Repair a specific module |
| `sandip-web-migrator repair --failed-only` | Retry only failed tasks |
| `sandip-web-migrator repair --missing-only` | Generate missing routes/features from Traceability Matrix |
| `sandip-web-migrator repair --verify` | Re-run full verification without modifying code |
| `sandip-web-migrator repair --rollback` | Revert to last verified Git checkpoint |
| `sandip-web-migrator status` | Show module status, Completeness Score & retry counts |
| `sandip-web-migrator doctor` | Check local runtimes (`node`, `git`, `php`, `composer`) |

---

## 5. Database, Shadow Testing & Pre-Delivery Security Gate

### A. Database Migration Intelligence
- Maps tables, foreign keys, indexes, and constraints into target migrations.
- **Stored Procedures & Triggers:** Detected via static scan and flagged for human review rather than unsafe blind conversion.
- **Data Integrity (`--db-mode schema-and-data`):** Batch-migrates rows and verifies row counts and table checksums.

### B. Shadow & Differential Testing
- Compares Legacy vs. Migrated HTTP status codes, JSON payload structures, business calculations, and validation errors (422/401/403) while ignoring timestamps/tokens.
- **Side-Effect Guard:** External payments, emails, and webhooks must run against mock/sandbox adapters during shadow tests.

### C. Pre-Delivery Test & Security Gate (`SECURITY_REPORT.md`)
Before returning the final output path, the engine executes:
1. **Full Test Run:** Target unit/integration tests (`php artisan test` / `npm test`) + full Playwright E2E regression suite.
2. **Dependency Audit:** `composer audit` (PHP) and `npm audit` (Node/React).
3. **Static & Config Security Checks:**
   - Hardcoded secrets / `.env` exposure
   - Unparameterized SQL queries (SQLi)
   - Unescaped output (`{!! !!}`, `dangerouslySetInnerHTML`) & missing CSRF tokens
   - Weak password hashing (`md5`/`sha1` -> `bcrypt`/`argon2`)
   - Missing auth middleware or ownership checks (IDOR)
   - Production misconfigurations (`APP_DEBUG=false`, `HttpOnly`/`SameSite` cookies)
4. **Gate Decision:**
   - **Critical/High findings or test failures:** Trigger Repair Engine (up to 5 retries). If unresolved, return status `Completed with Issues` with exact file/line remediation in `SECURITY_REPORT.md`.
   - **Zero Critical/High findings & all tests pass:** Return `Completed` with Output Path, `README.md`, `MIGRATION_REPORT.md`, and `SECURITY_REPORT.md`.

---

## 6. Phase-Wise Implementation Roadmap

1. **v0.1.0 (Current — Completed):** Core `SKILL.md`, `mcp-config.json`, `schemas/migration_state.schema.json`, `references/`, `tests/fixtures/legacy-php-crud/`, zero-dependency `npm` CLI (`init`, `validate`, `doctor`), and GitHub Actions CI + npm publish workflow.
2. **v0.2.0 — Output Contract & Discovery Engine:** Implement `migrate` command with sibling `<source>-migrated/` + `--output`, AST/route/DB dependency graph builder, Feature Traceability Matrix, and auto-generated `README.md` (Local + Server Ready).
3. **v0.3.0 — Verification & Repair Engine:** Implement `repair` (`--module`, `--failed-only`, `--missing-only`, `--verify`, `--rollback`), `status`, regression runner, and 5-retry checkpoint/rollback ledger.
4. **v0.4.0 — Pre-Delivery Security & Differential Engine:** Integrate `composer audit` / `npm audit`, static SAST security rules, `SECURITY_REPORT.md` generator, and Shadow/Differential response comparator.
5. **v1.0.0 — Adaptive Multi-Agent & Strangler Mode:** Add Git worktree isolation for parallel specialist agents, Database batch/checksum engine, and optional `--strategy strangler` reverse-proxy generator.
