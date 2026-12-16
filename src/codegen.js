'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { applyUiThemeToLaravel } = require('./ui_themes');

function writeIfMissingOrUpdate(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
}

function generateEnvExample(outputDir, state) {
  const content = `APP_NAME="${state.project_name}"
APP_ENV=production
APP_DEBUG=false
APP_URL=${state.target_url}

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=${state.project_name.replace(/[^a-zA-Z0-9_]/g, '_')}
DB_USERNAME=root
DB_PASSWORD=
`;
  writeIfMissingOrUpdate(path.join(outputDir, '.env.example'), content);
}

function generateLaravelScaffold(outputDir, state) {
  const generated = [];

  const migrationPath = 'database/migrations/2026_01_01_000001_create_migrated_tables.php';
  const tables = state.modules.flatMap((m) => m.db_tables || []);
  const uniqueTables = [...new Set(tables)];
  const schemaBlocks = uniqueTables
    .map(
      (t) => `        Schema::create('${t}', function (Blueprint $table) {
            $table->id();
            $table->timestamps();
        });`
    )
    .join('\n\n');

  writeIfMissingOrUpdate(
    path.join(outputDir, migrationPath),
    `<?php

use Illuminate\\Database\\Migrations\\Migration;
use Illuminate\\Database\\Schema\\Blueprint;
use Illuminate\\Support\\Facades\\Schema;

return new class extends Migration {
    public function up(): void
    {
${schemaBlocks || "        // Add table definitions here"}
    }

    public function down(): void
    {
${uniqueTables.map((t) => `        Schema::dropIfExists('${t}');`).join('\n')}
    }
};
`
  );
  generated.push({ module: 'database', file: migrationPath });

  const authCtrlPath = 'app/Http/Controllers/AuthController.php';
  writeIfMissingOrUpdate(
    path.join(outputDir, authCtrlPath),
    `<?php

namespace App\\Http\\Controllers;

use Illuminate\\Http\\Request;
use Illuminate\\Support\\Facades\\Auth;

class AuthController extends Controller
{
    public function showLogin()
    {
        return view('auth.login');
    }

    public function login(Request $request)
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required'],
        ]);

        if (Auth::attempt($credentials)) {
            $request->session()->regenerate();
            return redirect()->intended('/items');
        }

        return back()->withErrors(['email' => 'Invalid email or password.'])->onlyInput('email');
    }

    public function logout(Request $request)
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();
        return redirect('/login');
    }
}
`
  );
  generated.push({ module: 'auth', file: authCtrlPath });

  const itemCtrlPath = 'app/Http/Controllers/ItemController.php';
  writeIfMissingOrUpdate(
    path.join(outputDir, itemCtrlPath),
    `<?php

namespace App\\Http\\Controllers;

use Illuminate\\Http\\Request;
use Illuminate\\Support\\Facades\\DB;

class ItemController extends Controller
{
    public function index()
    {
        return view('items.index');
    }

    public function edit(int $id)
    {
        $item = DB::table('items')->where('id', $id)->first();
        return view('items.index', compact('item'));
    }

    public function update(Request $request, int $id)
    {
        return redirect()->route('items.index');
    }
}
`
  );
  generated.push({ module: 'core-crud', file: itemCtrlPath });

  const routesPath = 'routes/web.php';
  writeIfMissingOrUpdate(
    path.join(outputDir, routesPath),
    `<?php

use App\\Http\\Controllers\\AuthController;
use App\\Http\\Controllers\\ItemController;
use Illuminate\\Support\\Facades\\Route;

Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
Route::post('/login', [AuthController::class, 'login']);
Route::post('/logout', [AuthController::class, 'logout'])->name('logout');

Route::middleware('auth')->group(function () {
    Route::get('/', [ItemController::class, 'index']);
    Route::get('/items', [ItemController::class, 'index'])->name('items.index');
});
`
  );
  generated.push({ module: 'core-crud', file: routesPath });

  // Apply selectable UI Theme (bootstrap | tailwind | custom | legacy-parity)
  const uiFiles = applyUiThemeToLaravel(outputDir, state);
  for (const uf of uiFiles) {
    generated.push({ module: 'core-crud', file: uf });
  }

  return generated;
}

function generateNextjsScaffold(outputDir) {
  const generated = [];
  const loginPage = 'src/app/login/page.tsx';
  writeIfMissingOrUpdate(
    path.join(outputDir, loginPage),
    `export default function LoginPage() {
  return (
    <main>
      <h1>Sign In</h1>
      <form method="POST">
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" required />
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" required />
        <button type="submit">Log In</button>
      </form>
    </main>
  );
}
`
  );
  generated.push({ module: 'auth', file: loginPage });

  const itemsPage = 'src/app/items/page.tsx';
  writeIfMissingOrUpdate(
    path.join(outputDir, itemsPage),
    `export default function ItemsPage() {
  return (
    <main>
      <h1>Items</h1>
    </main>
  );
}
`
  );
  generated.push({ module: 'core-crud', file: itemsPage });

  return generated;
}

function runWaveCodegen(outputDir, state) {
  generateEnvExample(outputDir, state);
  const isNext = state.target_stack.toLowerCase().includes('next');
  const generated = isNext ? generateNextjsScaffold(outputDir) : generateLaravelScaffold(outputDir, state);

  const byModule = new Map();
  for (const item of generated) {
    if (!byModule.has(item.module)) byModule.set(item.module, []);
    byModule.get(item.module).push(item.file);
  }

  for (const entry of state.traceability || []) {
    const files = byModule.get(entry.module);
    if (files && files.length > 0) {
      entry.target_equivalent = files.map((f) => `\`${f}\``).join(', ');
    }
  }

  return generated;
}

module.exports = {
  runWaveCodegen,
};
