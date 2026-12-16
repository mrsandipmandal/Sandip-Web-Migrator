'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function detectPhpDrivers() {
  const res = spawnSync('php', ['-m'], { encoding: 'utf8' });
  if (res.status !== 0) {
    return { available: false, drivers: [] };
  }
  const mods = (res.stdout || '')
    .split(/\r?\n/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return {
    available: true,
    pdoMysql: mods.includes('pdo_mysql'),
    pdoSqlite: mods.includes('pdo_sqlite'),
    drivers: mods.filter((m) => m.startsWith('pdo') || m.includes('mysql') || m.includes('sqlite')),
  };
}

function inspectRuntimeReadiness(targetDir) {
  const absDir = path.resolve(targetDir);
  const warnings = [];
  const checks = [];
  const php = detectPhpDrivers();

  const phpunitPath = path.join(absDir, 'phpunit.xml');
  if (fs.existsSync(phpunitPath)) {
    const xml = fs.readFileSync(phpunitPath, 'utf8');
    const usesSqliteMemory = /DB_CONNECTION[^>]+value=["']sqlite["']/i.test(xml);
    if (usesSqliteMemory && php.available && !php.pdoSqlite) {
      warnings.push('phpunit.xml configures sqlite :memory:, but pdo_sqlite is not installed; PHPUnit DB tests will throw "could not find driver".');
      checks.push({ id: 'phpunit-pdo-driver', passed: false, detail: 'Missing pdo_sqlite while phpunit.xml sets DB_CONNECTION=sqlite.' });
    } else {
      checks.push({ id: 'phpunit-pdo-driver', passed: true, detail: 'PHPUnit DB driver matches available PHP extensions.' });
    }
  }

  const gitignorePath = path.join(absDir, '.gitignore');
  if (fs.existsSync(gitignorePath)) {
    const gi = fs.readFileSync(gitignorePath, 'utf8');
    const missingIgnores = [];
    if (!gi.includes('.env')) missingIgnores.push('.env');
    if (fs.existsSync(path.join(absDir, 'storage', 'app', 'google-drive')) && !gi.includes('google-drive')) {
      missingIgnores.push('storage/app/google-drive/');
    }
    checks.push({
      id: 'gitignore-secrets',
      passed: missingIgnores.length === 0,
      detail: missingIgnores.length === 0
        ? '.gitignore protects sensitive environment & credential paths.'
        : `Add to .gitignore: ${missingIgnores.join(', ')}`,
    });
  }

  const gdDir = path.join(absDir, 'storage', 'app', 'google-drive');
  if (fs.existsSync(gdDir)) {
    const files = ['credentials.json', 'token.json'].map((f) => path.join(gdDir, f)).filter((p) => fs.existsSync(p));
    let permOk = true;
    for (const p of files) {
      const mode = fs.statSync(p).mode & 0o777;
      if ((mode & 0o077) !== 0) {
        permOk = false;
        warnings.push(`${path.basename(p)} has permissive permissions (${mode.toString(8)}); recommend chmod 600.`);
      }
    }
    checks.push({
      id: 'credential-file-permissions',
      passed: permOk,
      detail: permOk ? 'Secret JSON files restrict group/world access.' : 'Restrict secret JSON files to mode 0600.',
    });
  }

  return {
    passed: checks.every((c) => c.passed),
    php,
    checks,
    warnings,
  };
}

module.exports = {
  detectPhpDrivers,
  inspectRuntimeReadiness,
};
