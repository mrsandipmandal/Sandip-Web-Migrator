'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const REPO_ROOT = path.resolve(__dirname, '..');
const CLI = path.join(REPO_ROOT, 'bin', 'cli.js');
const FIXTURE = path.join(REPO_ROOT, 'tests', 'fixtures', 'legacy-php-crud');

function runCli(args, cwd = REPO_ROOT) {
  return spawnSync('node', [CLI, ...args], { cwd, encoding: 'utf8' });
}

test('CLI --version, --help, and doctor succeed', () => {
  const ver = runCli(['--version']);
  assert.equal(ver.status, 0);
  assert.match(ver.stdout.trim(), /^\d+\.\d+\.\d+$/);

  const help = runCli(['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /sandip-web-migrator/);

  const doc = runCli(['doctor']);
  assert.equal(doc.status, 0);
  assert.match(doc.stdout, /\[OK\] node/);
});

test('init copies skill and MCP assets into target directory', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'swm-init-'));
  try {
    const res = runCli(['init', '--target', tmp]);
    assert.equal(res.status, 0);
    assert.ok(fs.existsSync(path.join(tmp, 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(tmp, 'mcp-config.json')));
    assert.ok(fs.existsSync(path.join(tmp, 'schemas', 'migration_state.schema.json')));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('migrate, validate, status, and repair workflow works non-destructively', () => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swm-migrated-'));
  try {
    const mig = runCli(['migrate', FIXTURE, '--output', outDir, '--target-stack', 'laravel-13-react']);
    assert.equal(mig.status, 0, mig.stderr);

    const summary = JSON.parse(mig.stdout);
    assert.equal(summary.migrated_project_path, outDir);
    assert.equal(summary.total_modules, 3);

    for (const file of ['migration_state.json', 'MIGRATION_PLAN.md', 'MIGRATION_REPORT.md', 'SECURITY_REPORT.md', 'README.md']) {
      assert.ok(fs.existsSync(path.join(outDir, file)), `Missing ${file}`);
    }

    // Original fixture must remain untouched (no migration_state.json created there)
    assert.equal(fs.existsSync(path.join(FIXTURE, 'migration_state.json')), false);

    const val = runCli(['validate', path.join(outDir, 'migration_state.json')]);
    assert.equal(val.status, 0, val.stderr);

    const st = runCli(['status', '--dir', outDir]);
    assert.equal(st.status, 0);
    assert.match(st.stdout, /Score:\s+0%/);

    const ver = runCli(['repair', '--dir', outDir, '--verify']);
    assert.equal(ver.status, 0);
    assert.match(ver.stdout, /Security Gate: PASSED/);

    // Test 5-retry hard limit on auth module
    for (let i = 1; i <= 6; i++) {
      const rep = runCli(['repair', '--dir', outDir, '--module', 'auth']);
      assert.equal(rep.status, 0);
    }
    const state = JSON.parse(fs.readFileSync(path.join(outDir, 'migration_state.json'), 'utf8'));
    const authMod = state.modules.find((m) => m.name === 'auth');
    assert.equal(authMod.retry_count, 5);
    assert.equal(authMod.status, 'blocked');
    assert.equal(state.current_phase, 'blocked');
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});

test('security audit flags weak MD5 and hardcoded secrets', () => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swm-sec-'));
  try {
    const mig = runCli(['migrate', FIXTURE, '--output', outDir]);
    assert.equal(mig.status, 0);

    fs.writeFileSync(
      path.join(outDir, 'vuln.php'),
      '<?php\n$api_key = "supersecret12345";\n$h = md5($_POST["password"]);\n',
      'utf8'
    );

    const ver = runCli(['repair', '--dir', outDir, '--verify']);
    assert.equal(ver.status, 0);
    assert.match(ver.stdout, /Security Gate: FAILED/);

    const secReport = fs.readFileSync(path.join(outDir, 'SECURITY_REPORT.md'), 'utf8');
    assert.match(secReport, /Hardcoded Secret/);
    assert.match(secReport, /Weak Cryptography/);

    // Even if all modules were marked committed, security failure must yield completed_with_issues
    const statePath = path.join(outDir, 'migration_state.json');
    const st = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    st.modules.forEach((m) => { m.status = 'committed'; });
    fs.writeFileSync(statePath, JSON.stringify(st, null, 2));
    runCli(['repair', '--dir', outDir, '--verify']);
    const updated = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    assert.equal(updated.current_phase, 'completed_with_issues');
    assert.equal(runCli(['validate', statePath]).status, 0);
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});

test('codegen, db checksums, strangler artifacts, and php-lint verification', () => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swm-strangler-'));
  try {
    const mig = runCli(['migrate', FIXTURE, '--output', outDir, '--strategy', 'strangler', '--db-mode', 'schema-and-data']);
    assert.equal(mig.status, 0, mig.stderr);

    assert.ok(fs.existsSync(path.join(outDir, 'routes', 'web.php')));
    assert.ok(fs.existsSync(path.join(outDir, 'app', 'Http', 'Controllers', 'AuthController.php')));
    assert.ok(fs.existsSync(path.join(outDir, 'database', 'migration_checksums.sql')));
    assert.ok(fs.existsSync(path.join(outDir, 'database', 'batch_verify.sh')));
    assert.ok(fs.existsSync(path.join(outDir, 'strangler', 'nginx.conf')));
    assert.ok(fs.existsSync(path.join(outDir, 'strangler', 'worktrees.sh')));

    const ver = runCli(['repair', '--dir', outDir, '--verify']);
    assert.equal(ver.status, 0);
    assert.match(ver.stdout, /Tests: PASSED/);
    assert.match(ver.stdout, /\[PASS\] php-lint/);
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});

test('differential testing compares endpoints and enforces side-effect guard', async () => {
  const http = require('node:http');
  const { runDifferentialTests } = require('../src/diff_test');

  const srv1 = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<h1>Items</h1><input type="hidden" name="_token" value="abc123">');
  });
  const srv2 = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<h1>Items</h1><input type="hidden" name="_token" value="xyz789">');
  });

  await new Promise((r) => srv1.listen(0, '127.0.0.1', r));
  await new Promise((r) => srv2.listen(0, '127.0.0.1', r));

  try {
    const url1 = `http://127.0.0.1:${srv1.address().port}`;
    const url2 = `http://127.0.0.1:${srv2.address().port}`;

    const summary = await runDifferentialTests({
      legacyUrl: url1,
      targetUrl: url2,
      routes: [
        { legacy: '/index.php', target: '/items', method: 'GET' },
        { legacy: '/delete.php', target: '/items/1', method: 'POST' },
      ],
    });

    assert.equal(summary.allMatched, true);
    assert.equal(summary.results[0].match, true);
    assert.equal(summary.results[1].skipped, true);
  } finally {
    srv1.close();
    srv2.close();
  }
});

test('Python CLI entrypoint works via python3 -m sandip_web_migrator.cli', () => {
  const res = spawnSync('python3', ['-m', 'sandip_web_migrator.cli', '--version'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  assert.equal(res.status, 0);
  assert.match(res.stdout.trim(), /^\d+\.\d+\.\d+$/);
});

test('parity-audit detects SQL LIMIT 1 / Edit / Print gaps and passes when parity is present', () => {
  const srcDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swm-par-src-'));
  const tgtDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swm-par-tgt-'));
  try {
    fs.writeFileSync(path.join(srcDir, 'news.php'), "<?php $r = $db->search_custom($f, $o, 'limit 1', ['sl'=>'DESC']); // FIND_IN_SET\n", 'utf8');
    fs.writeFileSync(path.join(srcDir, 'item_edit.php'), '<?php // edit page\n', 'utf8');
    fs.writeFileSync(path.join(srcDir, 'item_print.php'), '<?php // print page\n', 'utf8');
    fs.writeFileSync(path.join(srcDir, 'item_xl.php'), '<?php // export csv\n', 'utf8');

    // Target missing parity features -> fails
    fs.writeFileSync(path.join(tgtDir, 'Controller.php'), "<?php return DB::table('news')->get();\n", 'utf8');
    const failRes = runCli(['parity-audit', '--source', srcDir, '--dir', tgtDir]);
    assert.equal(failRes.status, 1);
    const failJson = JSON.parse(failRes.stdout);
    assert.equal(failJson.passed, false);

    // Target with full parity -> passes
    fs.writeFileSync(
      path.join(tgtDir, 'Controller.php'),
      "<?php\n$n = DB::table('news')->whereRaw('FIND_IN_SET(?, csp_id)', [$u])->first();\nfunction updateItem() { return response()->streamDownload(fn() => fputcsv(fopen('php://output','w'), []), 'a.csv'); }\n// window.print()\n",
      'utf8'
    );
    const passRes = runCli(['parity-audit', '--source', srcDir, '--dir', tgtDir]);
    assert.equal(passRes.status, 0, passRes.stderr);
    const passJson = JSON.parse(passRes.stdout);
    assert.equal(passJson.passed, true);
    assert.equal(passJson.parity_score, 100);
    // Verify UI themes and MIGRATION_MEMORY.json
    const twOut = fs.mkdtempSync(path.join(os.tmpdir(), 'swm-tw-'));
    try {
      const twRes = runCli(['migrate', FIXTURE, '--output', twOut, '--ui', 'tailwind', '--db-mode', 'schema-and-data']);
      assert.equal(twRes.status, 0, twRes.stderr);
      const layoutTw = fs.readFileSync(path.join(twOut, 'resources', 'views', 'layouts', 'app.blade.php'), 'utf8');
      assert.match(layoutTw, /tailwindcss/);
      assert.ok(fs.existsSync(path.join(twOut, 'MIGRATION_MEMORY.json')));
      assert.ok(fs.existsSync(path.join(twOut, 'database', 'DATA_IMPORT_CHECKLIST.md')));

      const custDir = path.join(REPO_ROOT, 'tests', 'fixtures', 'custom-html-theme');
      const appUiRes = runCli(['apply-ui', '--dir', twOut, '--ui', 'custom', '--template-dir', custDir]);
      assert.equal(appUiRes.status, 0, appUiRes.stderr);
      const layoutCust = fs.readFileSync(path.join(twOut, 'resources', 'views', 'layouts', 'app.blade.php'), 'utf8');
      assert.match(layoutCust, /vendor\/custom-theme\/css\/custom\.css/);
    } finally {
      fs.rmSync(twOut, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(srcDir, { recursive: true, force: true });
    fs.rmSync(tgtDir, { recursive: true, force: true });
  }
});

test('db_engine resolves custom PKs like sl cleanly without assuming id', () => {
  const { generateDatabaseVerificationArtifacts } = require('../src/db_engine');
  const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'swm-db-'));
  try {
    const state = {
      project_name: 'custom-pk-demo',
      db_mode: 'schema-and-data',
      modules: [{ name: 'users', db_tables: ['main_signup', 'log_entries'] }],
    };
    const res = generateDatabaseVerificationArtifacts(tmpOut, state, { main_signup: 'sl' });
    const sql = fs.readFileSync(res.checksumSqlPath, 'utf8');
    assert.match(sql, /CONCAT_WS\('\|', `sl`\)/);
    assert.match(sql, /FROM `log_entries`/);
    assert.ok(fs.existsSync(res.dataImporterChecklistPath));
  } finally {
    fs.rmSync(tmpOut, { recursive: true, force: true });
  }
});

test('Node CLI forwards mcp command to Python stdio MCP server', () => {
  const res = spawnSync('node', [CLI, 'mcp'], {
    cwd: REPO_ROOT,
    input: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) + '\n',
    encoding: 'utf8',
  });
  assert.equal(res.status, 0, res.stderr);
  const parsed = JSON.parse(res.stdout.trim());
  assert.equal(parsed.result.serverInfo.name, 'sandip-web-migrator');
});
