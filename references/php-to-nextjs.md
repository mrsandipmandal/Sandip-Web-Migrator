# Conversion Rules: Legacy Procedural PHP -> Next.js (App Router)

Use these rules during **Phase 3 (Module-by-Module Migration)** when `target_stack` is `nextjs-*`.

---

## 1. Database & ORM (Prisma / Drizzle)

- Introspect the legacy SQL schema and define typed models in `prisma/schema.prisma` (or Drizzle schema).
- Replace all raw `mysqli` / `PDO` queries with parameterized ORM calls inside Server Components or Server Actions (`'use server'`).
- Never expose database clients or credentials to Client Components (`'use client'`).

## 2. Authentication & Sessions

- Replace `$_SESSION` with HTTP-only, `SameSite=Lax` signed session cookies (e.g., Auth.js / NextAuth or `jose` JWT session cookie).
- Hash passwords with `bcrypt` or `argon2` (`bcryptjs` / `node:crypto` scrypt).
- Protect private routes in `middleware.ts` and re-verify session + resource ownership inside every Server Action and Route Handler (`app/api/**`).

## 3. Routing & Rendering

- Map legacy pages to `app/` routes:
  - `login.php` -> `app/login/page.tsx`
  - `index.php` -> `app/items/page.tsx` (Server Component)
  - `create.php` -> `app/items/new/page.tsx`
  - `edit.php` -> `app/items/[id]/edit/page.tsx`
- Use Server Actions (`formAction` / `action={...}`) or Route Handlers for mutations, followed by `revalidatePath()` and `redirect()`.

## 4. Security & Environment

- Validate all inputs with `zod` before DB writes.
- React JSX escapes text by default; avoid `dangerouslySetInnerHTML`.
- Store `DATABASE_URL` and `AUTH_SECRET` in `.env.local` (never committed).
