# Contributing to Sandip Web Migrator

Thank you for your interest in contributing to **Sandip Web Migrator**! This project is an open-source AI Agent Skill + MCP workflow for migrating legacy web applications module-by-module with Playwright E2E verification.

## Ways to Contribute

1. **Add Framework Conversion Guides (`references/`):**
   - Examples: `php-to-django.md`, `php-to-rails.md`, `express-to-nextjs.md`, `flask-to-fastapi.md`.
   - Keep guides focused on: Database/ORM mapping, Auth/Sessions, Routing/Controllers, Security upgrades, and Environment configuration.
2. **Add Legacy App Test Fixtures (`tests/fixtures/`):**
   - Small, self-contained legacy apps with a `schema.sql` (or SQLite seed) and a `README.md`.
3. **Improve Templates & Schemas (`templates/`, `schemas/`):**
   - Keep `schemas/migration_state.schema.json` backwards-compatible where possible.
4. **Refine Guardrails & Self-Healing (`SKILL.md`, `references/self-healing-rules.md`):**
   - Keep `SKILL.md` lean; offload framework-specific details to `references/`.

## Local Verification Before Opening a PR

1. Validate JSON files:
   ```bash
   python3 -c "import json; json.load(open('schemas/migration_state.schema.json')); json.load(open('mcp-config.json'))"
   ```
2. Lint PHP fixtures:
   ```bash
   for f in tests/fixtures/legacy-php-crud/*.php; do php -l "$f"; done
   ```
3. Ensure all links in `README.md` and `SKILL.md` point to existing files.

## Pull Request Process

1. Fork the repository and create a feature branch (`feat/php-to-django-guide`).
2. Make focused, well-documented commits.
3. Ensure all GitHub Actions CI checks pass.
4. Open a Pull Request describing the motivation and what was tested.
