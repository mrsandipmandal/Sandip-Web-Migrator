# Sandip Web Migrator

[![CI](https://github.com/mrsandipmandal/Sandip-Web-Migrator/actions/workflows/ci.yml/badge.svg)](https://github.com/mrsandipmandal/Sandip-Web-Migrator/actions/workflows/ci.yml)
[![PyPI](https://img.shields.io/pypi/v/Sandip-Web-Migrator.svg)](https://pypi.org/project/Sandip-Web-Migrator/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

**A zero-dependency PyPI package, first-party stdio MCP Server (`swm mcp`), and AI Agent Skill that automates non-destructive, module-by-module migration of legacy web applications (e.g., procedural PHP + MySQL) to modern stacks (Laravel, Next.js) — with persistent `MIGRATION_MEMORY.json`, selectable Bootstrap / Tailwind / Custom UI templates, Playwright E2E verification, SQL & feature parity auditing, a 5-retry self-healing loop, and Git checkpoints.**

---

## Why Sandip Web Migrator?

"Big-bang" AI rewrites of legacy codebases fail because:
1. Context windows overflow on multi-page apps and subtle rules (`LIMIT 1`, `ORDER BY ASC`, `stat=0` active flags, `mpass`, GST/TDS math) get forgotten.
2. Migrated pages drop Edit, Print, Export, Filter, or Modal features.
3. Unbounded debug loops burn tokens without converging.

`sandip-web-migrator` solves this by combining **First-Party MCP Tools (`swm mcp`)**, **Persistent Micro-Detail Memory (`MIGRATION_MEMORY.json` + `migration_state.json`)**, **Selectable UI Themes**, and **5-Gate Verification**:

```mermaid
flowchart TB
    Src["Legacy App + DB (Read-Only)"] --> MCP["First-Party MCP Server (swm mcp) / PyPI CLI"]
    MCP --> P1["Phase 1: Deep Discovery & MIGRATION_MEMORY.json\n(SQL LIMIT/ORDER, FIND_IN_SET, stat=0, md5/mpass, Assets, Formulas)"]
    P1 --> P2["Phase 2: Baseline Playwright E2E Suite"]
    P2 --> UI{"Phase 3: UI Theme & Wave Codegen\n--ui bootstrap | tailwind | custom | legacy-parity"}
    UI --> Out["Separate Output (<source>-migrated/)\n+ Dynamic PK DB Importer + Runtime Auto-Tuner"]
    Out --> P4["Phase 4: 4-Gate Verification\nUnit/E2E + Diff-Test + Parity-Audit + Runtime-Check"]
    P4 -->|"Fail <= 5"| Rep["Self-Healing Repair Loop"]
    Rep --> P4
    P4 -->|"Fail > 5"| Blk["ERROR_REPORT.md & Stop"]
    P4 -->|"Pass"| Ck["Git Checkpoint & Next Wave"]
    Ck -->|"Pending Waves"| UI
    Ck -->|"All Waves Committed"| P5["Phase 5: Security Gate (SAST + Dependency Audit)\n& Final Handover (README + MIGRATION_REPORT + SECURITY_REPORT)"]
```

---

## Key Features (v0.2.0)

- **Non-Destructive Separate Output:** Always writes into `<source>-migrated/` or `--output <path>`; never modifies the original legacy application.
- **Persistent Micro-Detail Memory (`MIGRATION_MEMORY.json`):** Automatically extracts and tracks SQL `LIMIT 1`, `ORDER BY ASC/DESC`, `FIND_IN_SET`, year-sharded tables (`_2024`, `_2025`, `_2026`), `stat=0` active polarity, `md5()` -> `Hash::make()` transparent upgrades, secondary `mpass` gates, Captcha, Google Drive `credentials.json`/`token.json` CSP whitelists, Tax/TDS formulas, and Indian currency-in-words helpers.
- **Selectable UI Theme & Custom Template Engine:**
  - `--ui bootstrap` *(Default)*: Bootstrap 5.3 + Bootstrap Icons, collapsed role-based sidebar (`main_menu`), CSS horizontal marquee, image preview modal, and print-ready styles.
  - `--ui tailwind`: Tailwind CSS responsive sidebar, cards, modals, and form components.
  - `--ui custom --template-dir <path>`: Copies static assets (`css/`, `js/`, `images/`) into `public/vendor/custom-theme/` and wraps your HTML/Blade layout cleanly.
  - `--ui legacy-parity`: Preserves legacy AdminLTE-style structure with safe XSS escaping.
- **Zero-Dependency Native Python MCP Server (`swm mcp`):** Exposes `swm_discover`, `swm_migrate`, `swm_memory`, `swm_apply_ui_template`, `swm_parity_audit`, `swm_runtime_check`, `swm_repair`, and `swm_status` over stdio JSON-RPC 2.0 without requiring `npm`.
- **Dynamic Primary Key DB Integrity & Runtime Auto-Tuner:** Auto-detects non-`id` primary keys (`sl`, composite keys, or `COUNT(*)` fallback), checks `0000-00-00` nullable dates, validates PHP PDO drivers vs `phpunit.xml`, and checks `.gitignore` / `0600` credential permissions.

---

## Repository Structure

```text
Sandip-Web-Migrator/
├── .github/workflows/
│   ├── ci.yml                           # CI: JSON schemas, Node & Python MCP tests, PyPI wheel test, PHP+MySQL smoke test
│   └── pypi-publish.yml                 # Automated PyPI Trusted Publishing (OIDC) on v* tags
├── sandip_web_migrator/
│   ├── cli.py                           # PyPI CLI entrypoint (swm / sandip-web-migrator)
│   ├── mcp_server.py                    # Zero-dependency stdio MCP server (swm mcp)
│   └── engine.py                        # Pure-Python discovery, parity audit, UI template & runtime engine
├── bin/cli.js                           # Node CLI entrypoint
├── src/
│   ├── discovery.js                     # Dependency & SQL metadata discovery
│   ├── query_extractor.js               # Micro-detail extractor (SQL, auth, formulas, UI widgets, assets)
│   ├── memory.js                        # MIGRATION_MEMORY.json generator
│   ├── ui_themes.js                     # Bootstrap / Tailwind / Custom HTML template engine
│   ├── codegen.js                       # Framework wave scaffolding
│   ├── db_engine.js                     # Dynamic-PK checksum SQL & data import checklist
│   ├── query_parity.js                  # SQL LIMIT/ORDER, Edit/Print/Export & Menu parity verifier
│   ├── runtime_check.js                 # PHP PDO driver, .gitignore & secret permission checker
│   ├── diff_test.js                     # Session-aware shadow differential testing
│   ├── security.js                      # Static SAST + dependency audit gate
│   └── repair.js                        # Bounded 5-retry repair & Git rollback engine
├── schemas/
│   ├── migration_state.schema.json      # Strict JSON Schema for workflow state
│   └── migration_memory.schema.json     # Schema for MIGRATION_MEMORY.json micro-contracts
├── templates/
│   ├── ui/bootstrap/layout.blade.php    # Bootstrap 5.3 layout shell
│   ├── ui/tailwind/layout.blade.php     # Tailwind CSS layout shell
│   ├── MIGRATION_PLAN.template.md
│   ├── ERROR_REPORT.template.md
│   └── playwright.config.template.ts
├── references/                          # Framework conversion, E2E & repair SOPs
├── tests/                               # Node CLI tests, Python MCP tests & legacy PHP+MySQL fixture
├── SKILL.md                             # Master 5-phase SOP for AI coding agents
├── mcp-config.json                      # Ready-to-merge MCP server configuration
├── pyproject.toml
└── LICENSE
```

---

## Prerequisites

- **Python** `>= 3.10` (PyPI package `Sandip-Web-Migrator` works standalone with **zero external pip dependencies** and no mandatory `npm` usage)
- **Git** (for per-module checkpoints & rollback)
- **Source & Target Runtimes** (e.g., PHP `>= 8.1` + MySQL `8.0` + Composer for Laravel; or Node.js `>= 20` for Next.js / Playwright MCP)

---

## Quick Start

### 1. Install via PyPI (Recommended)

```bash
pip install Sandip-Web-Migrator
```

Initialize agent assets or run commands directly:

```bash
swm init
swm doctor
swm migrate /path/to/legacy-app --target-stack laravel-13-react --ui bootstrap
swm migrate /path/to/legacy-app --ui tailwind --db-mode schema-and-data
swm migrate /path/to/legacy-app --ui custom --template-dir /path/to/custom-theme
swm apply-ui --dir /path/to/legacy-app-migrated --ui tailwind
swm parity-audit --source /path/to/legacy-app --dir /path/to/legacy-app-migrated
swm runtime-check --dir /path/to/legacy-app-migrated
swm repair --dir /path/to/legacy-app-migrated --verify
```

### 2. Configure MCP Servers

Merge [`mcp-config.json`](mcp-config.json) into your agent's MCP configuration (`swm mcp` runs natively in Python):

```bash
export MIGRATOR_WORKSPACE="/path/to/your/legacy-project"
export LEGACY_DB_DSN="mysql://user:password@127.0.0.1:3306/legacy_db"
```

| MCP Server | Package / Command | Purpose |
| :--- | :--- | :--- |
| `sandip-web-migrator` | `swm mcp` | Built-in Python stdio MCP server (`swm_discover`, `swm_migrate`, `swm_memory`, `swm_apply_ui_template`, `swm_parity_audit`, `swm_runtime_check`, `swm_repair`, `swm_status`) |
| `filesystem` | `@modelcontextprotocol/server-filesystem` | Read legacy files, scaffold target app, update state files |
| `shell` | `mcp-shell-server` | Run `php`, `composer`, `git`, and local dev servers |
| `database` | `@bytebase/dbhub` | Read-only inspection of legacy tables, foreign keys, and sample data |
| `playwright` | `@playwright/mcp@latest` | Execute E2E specs, capture DOM snapshots, console & network logs |

### 3. Five-Phase Workflow

1. **Phase 1 — Discovery & `MIGRATION_MEMORY.json`:** Scans source code & DB schema, extracts SQL/auth/asset/UI contracts into `MIGRATION_MEMORY.json`, and builds `MIGRATION_PLAN.md`.
2. **Phase 2 — Baseline E2E Generation:** Generates Playwright E2E specs (`tests/e2e/*.spec.ts`) against the legacy application.
3. **Phase 3 — Wave & Module Migration:** Migrates module by module using the chosen `--ui` theme (`bootstrap`, `tailwind`, `custom`, or `legacy-parity`) and `MIGRATION_MEMORY.json` contracts.
4. **Phase 4 — 5-Gate Verification & Self-Healing:** Runs unit/E2E tests, `swm diff-test`, `swm parity-audit`, and `swm runtime-check`. Enforces a hard limit of **5 repair retries** per module before writing `ERROR_REPORT.md`.
5. **Phase 5 — Pre-Delivery Security Gate & Handover:** Runs `composer audit` / `npm audit` + static SAST checks, generates `SECURITY_REPORT.md`, `MIGRATION_REPORT.md`, and production/local `README.md`.

---

## Testing Locally

```bash
# Node CLI & parity tests
node --test tests/cli.test.js

# Python MCP & engine tests
python3 -m unittest discover -s tests -v
```

---

## License

[MIT](LICENSE) © 2026 Sandip Mandal
