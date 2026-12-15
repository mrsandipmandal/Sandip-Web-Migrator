# Legacy PHP CRUD Fixture

A 5-page procedural PHP + MySQL application used to test `sandip-web-migrator`.

## Pages
- `login.php` / `logout.php` — Session + MD5 authentication
- `index.php` — Protected item list
- `create.php` — Create new item
- `edit.php` — Update existing item
- `delete.php` — Delete item

## Setup

1. Load `schema.sql` into MySQL:
   ```bash
   mysql -u root -p < schema.sql
   ```
2. Start the PHP built-in server:
   ```bash
   DB_USER=root DB_PASS=yourpass php -S 127.0.0.1:8000 -t tests/fixtures/legacy-php-crud
   ```
3. Demo credentials: `demo@example.com` / `password123`
