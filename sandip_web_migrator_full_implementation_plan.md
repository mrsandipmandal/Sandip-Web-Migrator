# Sandip Web Migrator — Full Implementation Plan

**Project Name:** `sandip-web-migrator`  
**Type:** AI Agent Skill + MCP Server Integration  
**Goal:** Automate end-to-end migration of legacy web applications (e.g., procedural PHP + MySQL) to modern frameworks (e.g., Laravel, Next.js, Django, Go) using a stateful, module-by-module workflow backed by automated Playwright E2E testing and a self-healing debug loop.

---

## 1. Architecture Overview

`sandip-web-migrator` separates **capabilities (MCP Tools)** from **intelligence (Skill SOP)** and **memory (State Tracker)**:

1. **MCP Layer (Hands & Eyes):** Connects the AI agent to the local filesystem, terminal/shell, legacy & target databases, and a real browser via Playwright.
2. **Skill Layer (Brain & Playbook):** A strict, phase-based Standard Operating Procedure (`SKILL.md`) paired with modular framework conversion guides (`references/`).
3. **State & Safety Layer (Memory):** A persistent `migration_state.json` file for resuming across context resets, plus automatic Git checkpoints after every verified module.

---

## 2. Target Repository Structure

```text
sandip-web-migrator/
├── README.md                              # Setup, prerequisites, and usage guide
├── SKILL.md                               # Master SOP and agent workflow rules
├── mcp-config.json                        # MCP server configuration template
├── schemas/
│   └── migration_state.schema.json        # Strict JSON schema for session persistence
├── templates/
│   ├── MIGRATION_PLAN.template.md         # Blueprint template generated during discovery
│   ├── ERROR_REPORT.template.md           # Escalation template when self-healing hits retry limit
│   └── playwright.config.template.ts      # Base Playwright E2E test configuration
├── references/
│   ├── php-to-laravel.md                  # Conversion rules: Legacy PHP -> Laravel
│   ├── php-to-nextjs.md                   # (Extensible) Conversion rules: Legacy PHP -> Next.js
│   ├── e2e-testing-standards.md           # Guidelines for writing resilient baseline E2E tests
│   └── self-healing-rules.md              # Log parsing, patching, and retry constraints
└── tests/
    └── fixtures/
        └── legacy-php-crud/               # 4-5 page procedural PHP + MySQL MVP test app
```

---

## 3. MCP Server Stack (`mcp-config.json`)

Configure the following MCP servers using environment variables so no credentials are hardcoded:

| MCP Server | Purpose | Key Operations |
| :--- | :--- | :--- |
| **Filesystem MCP** | Codebase read/write | Scan legacy files, scaffold target app, update `migration_state.json` |
| **Shell / Terminal MCP** | Command execution | Run `composer`, `php artisan`, `npm`, `git`, and start/stop local dev servers |
| **Database MCP** | Schema inspection | Read-only inspection of legacy tables, foreign keys, indexes, and sample data |
| **Playwright MCP** | E2E verification | Launch browser, execute test suites, capture DOM snapshots, console & network logs |

---

## 4. Core Workflow (`SKILL.md` Phases)

The agent must execute the migration in **four strict sequential phases** and always check for an existing `migration_state.json` on startup to resume from the last incomplete step.

### Phase 1: Discovery & Blueprinting
* **Action:** Scan the legacy codebase directory and inspect the database schema via MCP.
* **Outputs:**
  * Populate `MIGRATION_PLAN.md` (entry points, routes, authentication mechanism, database tables, third-party integrations, and dependency-ordered modules).
  * Initialize `migration_state.json` with all modules set to `status: "pending"`.
* **Constraint:** Do **not** write any target framework code during this phase. Wait for user confirmation of `MIGRATION_PLAN.md` if running in interactive mode.

### Phase 2: Baseline E2E Test Generation
* **Action:** Start the legacy application on a local port (e.g., `http://localhost:8000`).
* **Outputs:** Write Playwright E2E tests covering all core user flows (Authentication, CRUD operations, forms, and critical redirects) based on `references/e2e-testing-standards.md`.
* **Verification:** Run the Playwright suite against the **legacy app**. Every baseline test must pass before proceeding. This test suite becomes the behavioral "source of truth."

### Phase 3: Module-by-Module Migration
* **Action:** Select the next `pending` module from `migration_state.json` (ordered by dependency: e.g., `Database/Models` -> `Authentication` -> `Core CRUD` -> `Dashboard`).
* **Execution:**
  1. Load the target framework guide from `references/` (e.g., `references/php-to-laravel.md`).
  2. Generate migrations, models, controllers, routes, validation rules, and views/components for **only the active module**.
  3. Update `migration_state.json` status to `in_progress`.

### Phase 4: Verification, Self-Healing & Checkpoint
* **Action:** Point the Playwright E2E tests for the active module to the new target application server and execute them.
* **Self-Healing Loop (On Failure):**
  1. Capture Playwright trace, browser console errors, network status codes, and target server logs.
  2. Diagnose the root cause and apply a targeted code fix.
  3. Increment `retry_count` in `migration_state.json` and re-run the test.
  4. **Hard Limit:** Maximum **5 retries** per module. If the test still fails after 5 attempts, stop the loop, generate an error report using `templates/ERROR_REPORT.template.md`, and request human intervention.
* **Git Checkpoint (On Pass):**
  1. Update the module status in `migration_state.json` to `committed` and reset `retry_count` to `0`.
  2. Execute:
     ```bash
     git add .
     git commit -m "migrate(<module_name>): verified via E2E"
     ```
  3. Move to the next `pending` module until all modules are complete.

---

## 5. State Management Schema (`schemas/migration_state.schema.json`)

The state file ensures the agent never loses progress on large codebases:

```json
{
  "project_name": "string",
  "source_stack": "procedural-php-mysql",
  "target_stack": "laravel-11",
  "current_phase": "discovery | baseline_e2e | migrating | completed | blocked",
  "legacy_url": "http://localhost:8000",
  "target_url": "http://localhost:8001",
  "last_checkpoint_commit": "string",
  "modules": [
    {
      "name": "auth",
      "priority": 1,
      "status": "pending | in_progress | tested | committed | blocked",
      "legacy_files": ["login.php", "logout.php", "register.php"],
      "db_tables": ["users"],
      "e2e_spec": "tests/e2e/auth.spec.ts",
      "retry_count": 0
    }
  ]
}
```

---

## 6. Framework Conversion Rules (`references/php-to-laravel.md`)

Key mapping rules to enforce during Phase 3:
* **Database:** Convert raw `mysqli` / `PDO` queries to Laravel Migrations, Eloquent Models, and Query Builder / Relationships.
* **Authentication:** Replace `$_SESSION` and plain/MD5 password checks with Laravel Auth (`Hash::make`, Breeze/Sanctum, middleware protection).
* **Routing & Views:** Separate mixed PHP/HTML files into `routes/web.php`, dedicated Controllers, and Blade templates (`resources/views/`).
* **Security Upgrades:** Enforce `@csrf` tokens on all state-changing forms, Form Request validation, and XSS-safe `{{ }}` Blade escaping.
* **Environment:** Move hardcoded DB credentials and API keys into `.env` and `config/`.

---

## 7. Implementation Roadmap (Build Order for AI)

Execute the build of `sandip-web-migrator` in the following order:

1. **Milestone 1 — Scaffolding & Schemas:** Create the repository structure, `README.md`, `schemas/migration_state.schema.json`, and all files inside `templates/`.
2. **Milestone 2 — MCP Config & References:** Write `mcp-config.json`, `references/php-to-laravel.md`, `references/e2e-testing-standards.md`, and `references/self-healing-rules.md`.
3. **Milestone 3 — Master Skill:** Author `SKILL.md` tying all phases, state transitions, retry limits, and Git checkpoints together.
4. **Milestone 4 — MVP Test Fixture:** Build a small 4–5 page procedural PHP + MySQL app (Login, Item List, Create, Edit, Delete) in `tests/fixtures/legacy-php-crud/` with a `schema.sql` seed file.
5. **Milestone 5 — End-to-End Dry Run:** Run `sandip-web-migrator` against `tests/fixtures/legacy-php-crud/` to migrate it to Laravel, verify the baseline and target Playwright tests pass, and refine `SKILL.md` based on any edge cases encountered.

---

## 8. Guardrails & Best Practices
* **Keep `SKILL.md` Lean:** Offload framework-specific syntax and examples to `references/` so the agent's context window stays focused.
* **No Big-Bang Migrations:** Never allow the agent to convert more than one module at a time.
* **Human-in-the-Loop for Critical Paths:** Flag payment gateways, cron jobs, and destructive database schema changes for manual review before final deployment.