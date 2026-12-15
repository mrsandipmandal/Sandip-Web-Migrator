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
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});
