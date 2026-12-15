# Adding a New Framework Conversion Guide

`sandip-web-migrator` is designed to be extensible across any source/target web stack. Follow these steps to add a new conversion guide (for example, `php-to-django.md` or `express-to-nextjs.md`).

## 1. Create the Reference File

Add `references/<source>-to-<target>.md` with five required sections:

1. **Database & ORM Mapping:** How legacy tables, raw queries, and migrations translate to the target ORM.
2. **Authentication & Sessions:** Password hashing upgrade path (e.g., MD5 -> bcrypt/argon2), session/token handling, and route protection middleware.
3. **Routing, Controllers & Handlers:** URL mapping conventions and request validation.
4. **Templates & Security Upgrades:** XSS escaping, CSRF protection, and authorization/ownership checks.
5. **Environment & Configuration:** Moving hardcoded secrets into `.env` and config files.

## 2. Keep `SKILL.md` Lean

Do **not** embed framework-specific code snippets in `SKILL.md`. Phase 3 in `SKILL.md` dynamically loads the matching `references/*.md` file based on `source_stack` and `target_stack` in `migration_state.json`.

## 3. Add a Test Fixture (Optional but Recommended)

If introducing a new `source_stack`, add a minimal 4–5 page app under `tests/fixtures/<source>-crud/` with a database seed script and `README.md`.
