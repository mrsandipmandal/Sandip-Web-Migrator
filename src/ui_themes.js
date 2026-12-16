'use strict';

const fs = require('node:fs');
const path = require('node:path');

const PKG_ROOT = path.resolve(__dirname, '..');

function resolveUiTemplatePath(uiTheme, relTemplate) {
  const folder = uiTheme === 'tailwind' ? 'tailwind' : 'bootstrap';
  const candidates = [
    path.join(PKG_ROOT, 'templates', 'ui', folder, relTemplate),
    path.join(PKG_ROOT, 'templates', 'ui', 'bootstrap', relTemplate),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function copyDirRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function adaptCustomTemplateDir(templateDir, outputDir, state) {
  const absTpl = path.resolve(templateDir);
  if (!fs.existsSync(absTpl) || !fs.statSync(absTpl).isDirectory()) {
    throw new Error(`Custom template directory not found: ${absTpl}`);
  }

  const publicVendorDir = path.join(outputDir, 'public', 'vendor', 'custom-theme');
  for (const sub of ['css', 'js', 'images', 'img', 'assets', 'dist', 'plugins', 'fonts']) {
    const srcSub = path.join(absTpl, sub);
    if (fs.existsSync(srcSub) && fs.statSync(srcSub).isDirectory()) {
      copyDirRecursive(srcSub, path.join(publicVendorDir, sub));
    }
  }

  const layoutCandidates = ['layout.blade.php', 'app.blade.php', 'layout.html', 'index.html'];
  const pickedName = layoutCandidates.find((c) => fs.existsSync(path.join(absTpl, c)));
  let layoutHtml = pickedName
    ? fs.readFileSync(path.join(absTpl, pickedName), 'utf8')
    : fs.readFileSync(resolveUiTemplatePath('bootstrap', 'layout.blade.php'), 'utf8');

  layoutHtml = layoutHtml
    .replace(/(href|src)=["'](?!https?:\/\/|\/|{{|\{\{)(css|js|images|img|assets|dist|plugins|fonts)\/([^"']+)["']/gi, '$1="{{ asset(\'vendor/custom-theme/$2/$3\') }}"')
    .replace(/\{\{\s*SIDEBAR\s*\}\}/gi, "@includeIf('partials.dynamic-sidebar')")
    .replace(/\{\{\s*CONTENT\s*\}\}/gi, "@if(session('status'))<div class=\"alert alert-success\">{{ session('status') }}</div>@endif\n@yield('content')")
    .replace(/\{\{\s*PROJECT_NAME\s*\}\}/gi, state.project_name);

  if (!/@yield\(['"]content['"]\)/.test(layoutHtml)) {
    layoutHtml = layoutHtml.replace(/<\/body>/i, "\n<main>@yield('content')</main>\n</body>");
  }

  const outLayout = path.join(outputDir, 'resources', 'views', 'layouts', 'app.blade.php');
  fs.mkdirSync(path.dirname(outLayout), { recursive: true });
  fs.writeFileSync(outLayout, layoutHtml, 'utf8');

  const notesPath = path.join(outputDir, 'THEME_ADAPTATION_NOTES.md');
  fs.writeFileSync(
    notesPath,
    `# Custom Template Adaptation Notes\n\n- **Source Template Dir:** \`${absTpl}\`\n- **Picked Entry File:** \`${pickedName || 'fallback bootstrap'}\`\n- **Copied Static Assets To:** \`public/vendor/custom-theme/\`\n- **Generated Layout:** \`resources/views/layouts/app.blade.php\`\n`,
    'utf8'
  );

  return ['resources/views/layouts/app.blade.php', 'THEME_ADAPTATION_NOTES.md'];
}

function applyUiThemeToLaravel(outputDir, state) {
  const uiTheme = (state.ui_theme || 'bootstrap').toLowerCase();
  const created = [];

  if (uiTheme === 'custom' && state.template_dir) {
    created.push(...adaptCustomTemplateDir(state.template_dir, outputDir, state));
  } else {
    const layoutTpl = resolveUiTemplatePath(uiTheme, 'layout.blade.php');
    if (layoutTpl) {
      const content = fs.readFileSync(layoutTpl, 'utf8').replace(/\{\{PROJECT_NAME\}\}/g, state.project_name);
      const outLayout = path.join(outputDir, 'resources', 'views', 'layouts', 'app.blade.php');
      fs.mkdirSync(path.dirname(outLayout), { recursive: true });
      fs.writeFileSync(outLayout, content, 'utf8');
      created.push('resources/views/layouts/app.blade.php');
    }
  }

  const isTw = uiTheme === 'tailwind';
  const cardCls = isTw ? 'max-w-md mx-auto mt-10 bg-white p-6 rounded-lg shadow border border-slate-200' : 'card shadow-sm mx-auto mt-4';
  const inputCls = isTw ? 'w-full border border-slate-300 rounded px-3 py-2 text-sm' : 'form-control';
  const btnCls = isTw ? 'w-full bg-indigo-600 text-white py-2 rounded font-medium hover:bg-indigo-700' : 'btn btn-primary w-100';

  const loginView = `@extends('layouts.app')
@section('title', 'Sign In - ${state.project_name}')
@section('content')
<div class="${cardCls}" style="max-width:420px;">
    <div class="${isTw ? '' : 'card-body'}">
        <h2 class="${isTw ? 'text-lg font-bold mb-4' : 'h5 fw-bold mb-3'}">Sign In</h2>
        <form method="POST" action="{{ url('/login') }}">
            @csrf
            <div class="mb-3">
                <label class="${isTw ? 'block text-sm font-medium mb-1' : 'form-label'}">Email</label>
                <input name="email" type="email" class="${inputCls}" required value="{{ old('email') }}">
            </div>
            <div class="mb-3">
                <label class="${isTw ? 'block text-sm font-medium mb-1' : 'form-label'}">Password</label>
                <input name="password" type="password" class="${inputCls}" required>
            </div>
            <button type="submit" class="${btnCls}">Log In</button>
        </form>
    </div>
</div>
@endsection
`;
  const loginPath = path.join(outputDir, 'resources', 'views', 'auth', 'login.blade.php');
  fs.mkdirSync(path.dirname(loginPath), { recursive: true });
  fs.writeFileSync(loginPath, loginView, 'utf8');
  created.push('resources/views/auth/login.blade.php');

  const itemsView = `@extends('layouts.app')
@section('title', 'Items - ${state.project_name}')
@section('content')
<div class="${isTw ? 'bg-white p-5 rounded-lg shadow border border-slate-200' : 'card shadow-sm'}">
    <div class="${isTw ? '' : 'card-body'}">
        <h2 class="${isTw ? 'text-lg font-semibold mb-3' : 'h5 fw-bold mb-3'}">Items</h2>
        <p class="${isTw ? 'text-sm text-slate-600' : 'text-muted small'}">Theme active: <strong>${uiTheme}</strong></p>
    </div>
</div>
@endsection
`;
  const itemsPath = path.join(outputDir, 'resources', 'views', 'items', 'index.blade.php');
  fs.mkdirSync(path.dirname(itemsPath), { recursive: true });
  fs.writeFileSync(itemsPath, itemsView, 'utf8');
  created.push('resources/views/items/index.blade.php');

  return created;
}

module.exports = {
  resolveUiTemplatePath,
  adaptCustomTemplateDir,
  applyUiThemeToLaravel,
};
