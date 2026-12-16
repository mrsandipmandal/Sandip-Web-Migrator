# Sandip Web Migrator

[![CI](https://github.com/mrsandipmandal/Sandip-Web-Migrator/actions/workflows/ci.yml/badge.svg)](https://github.com/mrsandipmandal/Sandip-Web-Migrator/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

**An AI Agent Skill and MCP Server workflow that automates end-to-end, module-by-module migration of legacy web applications (e.g., procedural PHP + MySQL) to modern frameworks (e.g., Laravel, Next.js) — backed by Playwright E2E behavioral baselines, a bounded 5-retry self-healing loop, and automatic Git checkpoints.**

---

## Why Sandip Web Migrator?

"Big-bang" AI rewrites of legacy codebases fail because:
1. Context windows overflow on multi-page apps.
2. Behavior drifts silently from the original application.
3. Unbounded debug loops burn tokens without converging.

`sandip-web-migrator` solves this by separating **Capabilities (MCP Tools)**, **Playbook (Skill SOP)**, and **Memory (`migration_state.json` + Git)**:

```mermaid
flowchart LR
    A["Phase 1: Discovery & Blueprint"] --> B["Phase 2: Baseline E2E Tests"]
    B --> C["Phase 3: Migrate 1 Module"]
    C --> D["Phase 4: Playwright Verify"]
    D -->|Pass| E["Git Checkpoint & Next Module"]
    E -->|Pending Modules| C
    D -->|Fail <= 5| F["Self-Healing Patch"]
    F --> D
    D -->|Fail > 5| G["ERROR_REPORT.md & Stop"]
```

---

## Repository Structure

```text
Sandip-Web-Migrator/
├── .github/workflows/ci.yml             # CI: JSON schema, PHP lint, MySQL E2E smoke test
├── SKILL.md                             # Master 4-phase SOP for AI coding agents
├── mcp-config.json                      # Env-parameterized MCP server configuration
├── schemas/
│   └── migration_state.schema.json      # Strict JSON Schema for session persistence
├── templates/
│   ├── MIGRATION_PLAN.template.md       # Discovery blueprint template
│   ├── ERROR_REPORT.template.md         # Escalation report after 5 failed retries
│   └── playwright.config.template.ts    # Base Playwright config (legacy vs target URL)
├── references/
│   ├── php-to-laravel.md                # Conversion rules: Procedural PHP -> Laravel 11
│   ├── php-to-nextjs.md                 # Conversion rules: Procedural PHP -> Next.js
│   ├── e2e-testing-standards.md         # Resilient baseline Playwright test guidelines
│   └── self-healing-rules.md            # Diagnostic signals, minimal diffs, retry cap
├── docs/
│   └── adding-a-framework.md            # Guide for adding new source/target frameworks
├── tests/fixtures/legacy-php-crud/      # 5-page procedural PHP + MySQL MVP test app
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
└── LICENSE
```

---

## Prerequisites

- **Node.js** `>= 20` & `npm` / `npx` (for MCP servers and Playwright)
- **Git** (for per-module checkpoints)
- **Source Runtime** (e.g., PHP `>= 8.1` + MySQL `8.0` for the included legacy PHP fixture)
- **Target Runtime** (e.g., Composer + Laravel `11.x`, or Next.js `15.x`)

---

## Quick Start

### 1. Install via PyPI (Recommended) or Git Clone

Install the Python package (zero external pip dependencies):

```bash
pip install Sandip-Web-Migrator
```

Then initialize the skill and MCP assets in your project, or run migration commands directly:

```bash
swm init
swm doctor
swm migrate /path/to/legacy-app --target-stack laravel-13-react --ui bootstrap
swm migrate /path/to/legacy-app --ui tailwind
swm migrate /path/to/legacy-app --ui custom --template-dir /path/to/my-theme
swm parity-audit --source /path/to/legacy-app --dir /path/to/legacy-app-migrated
swm runtime-check --dir /path/to/legacy-app-migrated
swm repair --dir /path/to/legacy-app-migrated --verify
```

Alternatively, clone directly into your global skills directory:

```bash
git clone https://github.com/mrsandipmandal/Sandip-Web-Migrator.git ~/.agents/skills/sandip-web-migrator
```

### 2. Configure MCP Servers

Merge [`mcp-config.json`](mcp-config.json) into your agent's MCP configuration and export the required environment variables (never hardcode credentials):

```bash
export MIGRATOR_WORKSPACE="/path/to/your/legacy-project"
export LEGACY_DB_DSN="mysql://user:password@127.0.0.1:3306/legacy_db"
```

| MCP Server | Package / Command | Purpose |
| :--- | :--- | :--- |
| `sandip-web-migrator` | `swm mcp` | Built-in Python stdio MCP server (`swm_discover`, `swm_migrate`, `swm_memory`, `swm_apply_ui_template`, `swm_parity_audit`, `swm_runtime_check`, `swm_repair`, `swm_status`) |
| `filesystem` | `@modelcontextprotocol/server-filesystem` | Read legacy files, scaffold target app, update `migration_state.json` |
| `shell` | `mcp-shell-server` | Run `php`, `composer`, `git`, and local dev servers |
| `database` | `@bytebase/dbhub` | Read-only inspection of legacy tables, foreign keys, and sample data |
| `playwright` | `@playwright/mcp@latest` | Execute E2E specs, capture DOM snapshots, console & network logs |

### 3. Run a Migration

Prompt your AI agent:

> *"Use `sandip-web-migrator` to migrate this legacy PHP + MySQL app to Laravel 11."*

The agent executes **4 strict sequential phases**:

1. **Phase 1 — Discovery & Blueprinting:** Scans the legacy codebase and DB schema, produces `MIGRATION_PLAN.md` and `migration_state.json` (`status: "pending"`), and waits for your confirmation before writing target code.
2. **Phase 2 — Baseline E2E Generation:** Starts the legacy app (`http://localhost:8000`), writes Playwright E2E specs (`tests/e2e/*.spec.ts`), and verifies **all** tests pass against the legacy app.
3. **Phase 3 — Module-by-Module Migration:** Picks the highest-priority `pending` module, loads the matching guide from `references/`, and implements only that module.
4. **Phase 4 — Verification, Self-Healing & Checkpoint:** Points Playwright at the target app (`http://localhost:8001`).
   - **On Pass:** Commits `migrate(<module_name>): verified via E2E` and moves to the next module.
   - **On Fail:** Captures trace/console/network/server logs, applies a targeted fix, increments `retry_count` (hard limit: **5**). If still failing at 5, writes `ERROR_REPORT.md` and halts for human review.

---

## Testing the Included Legacy Fixture

A complete 5-page procedural PHP + MySQL app (`login.php`, `logout.php`, `index.php`, `create.php`, `edit.php`, `delete.php`) is included in [`tests/fixtures/legacy-php-crud/`](tests/fixtures/legacy-php-crud/README.md):

```bash
# 1. Load schema & seed data
mysql -u root -p < tests/fixtures/legacy-php-crud/schema.sql

# 2. Start PHP server
DB_USER=root DB_PASS=yourpass php -S 127.0.0.1:8000 -t tests/fixtures/legacy-php-crud
```

Demo login: `demo@example.com` / `password123`.

---

## Packaging & Distribution

- **PyPI Package (`Sandip-Web-Migrator`):** Zero-dependency Python CLI (`sandip-web-migrator` / `swm`) bundling the Agent Skill, MCP config, and migration engines. Automated releases run via [`.github/workflows/pypi-publish.yml`](.github/workflows/pypi-publish.yml) using PyPI Trusted Publishing (OIDC) on `v*` tags.
- **GitHub / AI Agent Skill:** Can also be cloned directly into `~/.agents/skills/sandip-web-migrator`.

---

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/adding-a-framework.md](docs/adding-a-framework.md) for adding new framework conversion guides or legacy test fixtures.

## License

[MIT](LICENSE) © 2026 Sandip Mandal
