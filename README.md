# Sandip Web Migrator

[![CI](https://github.com/mrsandipmandal/Sandip-Web-Migrator/actions/workflows/ci.yml/badge.svg)](https://github.com/mrsandipmandal/Sandip-Web-Migrator/actions/workflows/ci.yml)
[![PyPI](https://img.shields.io/pypi/v/Sandip-Web-Migrator.svg)](https://pypi.org/project/Sandip-Web-Migrator/)
[![npm](https://img.shields.io/npm/v/sandip-web-migrator.svg)](https://www.npmjs.com/package/sandip-web-migrator)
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

## How to Use (Step-by-Step)

### 1. Install (`PyPI` or `npm`)

Choose **either** Python (PyPI) **or** Node.js (npm):

```bash
# Option A: Python / PyPI (Zero external dependencies, includes native swm mcp)
pipx install Sandip-Web-Migrator   # Recommended on Ubuntu/Debian (PEP 668)
# OR inside a virtual environment:
# python3 -m venv ~/.swm-venv && ~/.swm-venv/bin/pip install Sandip-Web-Migrator

# Option B: Node.js / npm
npm install -g sandip-web-migrator
# or run without installing:
npx sandip-web-migrator --help
```

### 2. Step-by-Step Migration Walkthrough

#### Step 1 — Check your environment (`swm doctor`)
Verify that `python3`, `git`, `php`, `composer`, `node`, etc. are installed:
```bash
swm doctor
```

#### Step 2 — One-Command IDE / MCP & `/swm` Slash Command Setup (`swm init --ide`)
Automatically configures the skill, MCP server, and `/swm` command in your AI coding tool:
```bash
swm init --ide opencode      # OpenCode (~/.config/opencode/opencode.json + commands/swm.md + skill)
swm init --ide antigravity   # Antigravity (~/.gemini/antigravity/mcp_config.json + skill)
swm init --ide cursor        # Cursor (~/.cursor/mcp.json + skill)
swm init --ide claude        # Claude Desktop/Code + /swm command
swm init --ide vscode        # VS Code (.vscode/mcp.json)
swm init --ide all           # Auto-detect and configure all installed IDEs
```
*(Or run `swm init` with no flags to copy skill assets only into `.agents/skills/sandip-web-migrator/`.)*

#### Step 3 — Start a non-destructive migration (`swm migrate`)
Your original legacy folder is **never modified**. By default, `swm` creates `<source>-migrated/` next to it (or use `--output <custom-path>`):

```bash
# Default Bootstrap 5 UI + Laravel 13
swm migrate /var/www/html/my-php-app --target-stack laravel-13-react --ui bootstrap

# Tailwind CSS UI + Database schema & data import checklist
swm migrate /var/www/html/my-php-app --ui tailwind --db-mode schema-and-data

# Custom HTML/CSS/Blade theme from your own folder
swm migrate /var/www/html/my-php-app --ui custom --template-dir /path/to/my-html-theme
```

#### Step 4 — Switch UI template anytime (`swm apply-ui`)
Want to switch from Bootstrap to Tailwind or your custom theme after scaffolding?
```bash
swm apply-ui --dir /var/www/html/my-php-app-migrated --ui tailwind
# or custom template:
swm apply-ui --dir /var/www/html/my-php-app-migrated --ui custom --template-dir /path/to/my-html-theme
```

#### Step 5 — Verify SQL, Feature & Runtime Parity (`parity-audit`, `runtime-check`, `repair --verify`)
```bash
# 1. Verify legacy SQL LIMIT 1, FIND_IN_SET, Edit/Print/Export routes & dynamic sidebar
swm parity-audit --source /var/www/html/my-php-app --dir /var/www/html/my-php-app-migrated

# 2. Check PHP PDO drivers vs phpunit.xml, .gitignore & secret file permissions
swm runtime-check --dir /var/www/html/my-php-app-migrated

# 3. Run full tests + security audit + parity check (without editing code)
swm repair --dir /var/www/html/my-php-app-migrated --verify

# 4. View completeness score (%) and module status
swm status --dir /var/www/html/my-php-app-migrated
```

---

## Complete CLI Reference

| Command | Purpose & Flags |
| :--- | :--- |
| `swm doctor` | Checks installed tools (`python3`, `git`, `php`, `composer`, `node`, `npx`). |
| `swm init [--target <dir>]` | Copies `SKILL.md`, `mcp-config.json`, `schemas/`, `templates/`, and `references/` into `.agents/skills/sandip-web-migrator/` (or custom `--target`). |
| `swm migrate <source> [options]` | Scans `<source>` non-destructively, creates `MIGRATION_MEMORY.json`, `MIGRATION_PLAN.md`, `SECURITY_REPORT.md`, `README.md`, and scaffolds the target in `<source>-migrated/`.<br>**Flags:** `--output <dir>`, `--target-stack <stack>`, `--ui <bootstrap\|tailwind\|custom\|legacy-parity>`, `--template-dir <path>`, `--strategy <hybrid\|strangler>`, `--db-mode <schema-only\|schema-and-data>`. |
| `swm apply-ui --dir <target> --ui <theme>` | Installs or switches UI theme (`bootstrap`, `tailwind`, `custom --template-dir <path>`, `legacy-parity`) in `<target>`. |
| `swm parity-audit --source <src> --dir <target>` | Compares legacy `<src>` vs `<target>` for `LIMIT 1` (`->first()`), `FIND_IN_SET`, Edit/Print/Export companion coverage, and `main_menu` parity; writes `PARITY_AUDIT_REPORT.md`. |
| `swm runtime-check --dir <target>` | Checks PHP PDO extensions vs `phpunit.xml`, `.gitignore` protection for `.env`/Drive credentials, and `0600` file permissions. |
| `swm diff-test --dir <target>` | Compares live HTTP status, normalized HTML, and table row counts between `--legacy-url` (default `http://localhost:8000`) and `--target-url` (default `http://localhost:8001`). Supports `--legacy-cookie`, `--target-cookie`, `--allow-mutations`. |
| `swm repair --dir <target> [options]` | Runs tests, security audit, parity & runtime checks, or queues bounded (`<= 5` retries) repairs.<br>**Flags:** `--verify` (check only), `--module <name>`, `--failed-only`, `--missing-only`, `--rollback` (revert to `last_checkpoint_commit`). |
| `swm status --dir <target>` | Prints completeness score (`%`), current phase, and status of each module. |
| `swm validate [file]` | Validates `migration_state.json` against `schemas/migration_state.schema.json`. |
| `swm mcp` | Starts the built-in zero-dependency Python stdio MCP server. |

---

## Using with AI Agents (MCP Server)

Add `sandip-web-migrator` (`swm mcp`) to your AI client's MCP configuration (e.g., Antigravity, Claude Code, Cursor):

```json
{
  "mcpServers": {
    "sandip-web-migrator": {
      "command": "swm",
      "args": ["mcp"]
    }
  }
}
```

Or merge [`mcp-config.json`](mcp-config.json) for full `filesystem` + `shell` + `database` + `playwright` support:

```bash
export MIGRATOR_WORKSPACE="/path/to/your/legacy-project"
export LEGACY_DB_DSN="mysql://user:password@127.0.0.1:3306/legacy_db"
```

| MCP Tool / Server | Purpose |
| :--- | :--- |
| `swm_discover` / `swm_migrate` | Extract `MIGRATION_MEMORY.json` contracts and scaffold target directory with chosen UI theme |
| `swm_memory` / `swm_apply_ui_template` | Read/verify micro-contracts (`stat=0`, `LIMIT 1`, `mpass`) or switch Bootstrap/Tailwind/Custom UI |
| `swm_parity_audit` / `swm_runtime_check` | Verify SQL/Edit/Print/Export parity and PHP PDO / `.gitignore` readiness |
| `swm_repair` / `swm_status` | Verify gates, run bounded 5-retry repairs/rollbacks, and inspect completion score |
| `filesystem` / `shell` / `database` / `playwright` | Optional companion MCPs for file editing, artisan/git commands, read-only SQL inspection, and browser E2E |

---

### Five-Phase Migration Workflow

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
