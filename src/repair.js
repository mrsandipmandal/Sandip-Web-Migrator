'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { runSecurityAudit, generateSecurityReportMd } = require('./security');
const { generateMigrationReportMd, computeCompleteness } = require('./output');
const { auditTargetParity, generateParityAuditReportMd } = require('./query_parity');
const { inspectRuntimeReadiness } = require('./runtime_check');

const MAX_RETRIES = 5;

function loadState(targetDir) {
  const statePath = path.join(targetDir, 'migration_state.json');
  if (!fs.existsSync(statePath)) {
    throw new Error(`migration_state.json not found in ${targetDir}`);
  }
  return {
    statePath,
    state: JSON.parse(fs.readFileSync(statePath, 'utf8')),
  };
}

function saveState(statePath, state) {
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2) + '\n', 'utf8');
}

function findPhpFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['vendor', 'node_modules', '.git'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) findPhpFiles(full, out);
    else if (entry.name.endsWith('.php')) out.push(full);
  }
  return out;
}

function runTargetTests(absDir) {
  const results = [];
  const phpFiles = findPhpFiles(absDir);
  if (phpFiles.length > 0 && spawnSync('php', ['--version'], { encoding: 'utf8' }).status === 0) {
    let lintFailed = false;
    for (const f of phpFiles) {
      const res = spawnSync('php', ['-l', f], { encoding: 'utf8' });
      if (res.status !== 0) {
        lintFailed = true;
        results.push({ suite: `php-lint:${path.relative(absDir, f)}`, passed: false, detail: res.stderr || res.stdout });
      }
    }
    if (!lintFailed) {
      results.push({ suite: `php-lint (${phpFiles.length} files)`, passed: true, detail: 'All PHP files passed syntax check.' });
    }
  }

  if (fs.existsSync(path.join(absDir, 'artisan')) && fs.existsSync(path.join(absDir, 'vendor'))) {
    const res = spawnSync('php', ['artisan', 'test'], { cwd: absDir, encoding: 'utf8' });
    results.push({ suite: 'php artisan test', passed: res.status === 0, detail: (res.stdout || res.stderr || '').trim().slice(0, 300) });
  }

  if (fs.existsSync(path.join(absDir, 'package.json')) && fs.existsSync(path.join(absDir, 'node_modules'))) {
    const res = spawnSync('npm', ['test'], { cwd: absDir, encoding: 'utf8' });
    results.push({ suite: 'npm test', passed: res.status === 0, detail: (res.stdout || res.stderr || '').trim().slice(0, 300) });
  }

  if (fs.existsSync(path.join(absDir, 'playwright.config.ts')) && fs.existsSync(path.join(absDir, 'node_modules', '@playwright', 'test'))) {
    const res = spawnSync('npx', ['playwright', 'test'], { cwd: absDir, encoding: 'utf8' });
    results.push({ suite: 'playwright e2e', passed: res.status === 0, detail: (res.stdout || res.stderr || '').trim().slice(0, 300) });
  }

  const allPassed = results.every((r) => r.passed);
  return { allPassed, results };
}

function cmdStatus(targetDir) {
  const absDir = path.resolve(targetDir || process.cwd());
  const { state } = loadState(absDir);
  const { total, committed, failed, score } = computeCompleteness(state);

  console.log(`Project: ${state.project_name}`);
  console.log(`Source:  ${state.source_path || 'N/A'}`);
  console.log(`Output:  ${state.output_path || absDir}`);
  console.log(`Phase:   ${state.current_phase}`);
  console.log(`Score:   ${score}% (${committed}/${total} committed, ${failed} blocked)`);
  console.log('Modules:');
  for (const mod of state.modules) {
    console.log(`  - [${mod.status}] ${mod.name} (priority ${mod.priority}, retries ${mod.retry_count}/${MAX_RETRIES})`);
  }
}

function cmdRepair(options) {
  const absDir = path.resolve(options.dir || process.cwd());
  const { statePath, state } = loadState(absDir);

  if (options.rollback) {
    if (!state.last_checkpoint_commit) {
      console.error('Error: No last_checkpoint_commit recorded for rollback.');
      process.exit(1);
    }
    const res = spawnSync('git', ['reset', '--hard', state.last_checkpoint_commit], {
      cwd: absDir,
      encoding: 'utf8',
    });
    if (res.status !== 0) {
      console.error(`Rollback failed: ${res.stderr}`);
      process.exit(1);
    }
    console.log(`Rolled back to checkpoint commit: ${state.last_checkpoint_commit}`);
    return;
  }

  let targets = state.modules;
  if (options.module) {
    targets = targets.filter((m) => m.name === options.module);
    if (targets.length === 0) {
      console.error(`Error: Module "${options.module}" not found.`);
      process.exit(1);
    }
  } else if (options.failedOnly) {
    targets = targets.filter((m) => m.status === 'blocked' || m.status === 'in_progress');
  } else if (options.missingOnly) {
    targets = targets.filter((m) => m.status === 'pending');
  }

  const testRun = runTargetTests(absDir);
  const audit = runSecurityAudit(absDir);
  const runtimeAudit = inspectRuntimeReadiness(absDir);
  let parityAudit = { passed: true, score: 100 };
  if (state.source_path && fs.existsSync(state.source_path)) {
    parityAudit = auditTargetParity(state.source_path, absDir);
    fs.writeFileSync(path.join(absDir, 'PARITY_AUDIT_REPORT.md'), generateParityAuditReportMd(state.source_path, absDir, parityAudit), 'utf8');
  }
  fs.writeFileSync(path.join(absDir, 'SECURITY_REPORT.md'), generateSecurityReportMd(absDir, audit), 'utf8');

  if (options.verify) {
    const allCommitted = state.modules.every((m) => m.status === 'committed');
    if (allCommitted) {
      state.current_phase = testRun.allPassed && audit.gate === 'PASSED' && parityAudit.passed && runtimeAudit.passed
        ? 'completed'
        : 'completed_with_issues';
      saveState(statePath, state);
    }
    fs.writeFileSync(path.join(absDir, 'MIGRATION_REPORT.md'), generateMigrationReportMd(state, audit), 'utf8');
    console.log(`Verification complete (no code modified). Tests: ${testRun.allPassed ? 'PASSED' : 'FAILED'} | Security Gate: ${audit.gate} | Parity: ${parityAudit.score}% | Runtime: ${runtimeAudit.passed ? 'OK' : 'WARN'}`);
    for (const r of testRun.results) {
      console.log(`  ${r.passed ? '[PASS]' : '[FAIL]'} ${r.suite}`);
    }
    for (const w of runtimeAudit.warnings) {
      console.log(`  [WARN] ${w}`);
    }
    cmdStatus(absDir);
    return;
  }

  for (const mod of targets) {
    if (mod.status === 'committed') continue;
    if (mod.retry_count >= MAX_RETRIES) {
      mod.status = 'blocked';
      state.current_phase = 'blocked';
      console.log(`[BLOCKED] Module "${mod.name}" reached retry limit (${MAX_RETRIES}/${MAX_RETRIES}). Human review required.`);
      continue;
    }
    mod.retry_count += 1;
    mod.status = 'in_progress';
    console.log(`[REPAIR] Module "${mod.name}" queued for repair attempt ${mod.retry_count}/${MAX_RETRIES}.`);
  }

  saveState(statePath, state);
  fs.writeFileSync(path.join(absDir, 'MIGRATION_REPORT.md'), generateMigrationReportMd(state, audit), 'utf8');
  console.log(`Updated migration_state.json, MIGRATION_REPORT.md, and SECURITY_REPORT.md (Tests: ${testRun.allPassed ? 'PASSED' : 'FAILED'}, Security Gate: ${audit.gate}).`);
}

module.exports = {
  cmdStatus,
  cmdRepair,
  runTargetTests,
};
