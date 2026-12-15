'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { runSecurityAudit, generateSecurityReportMd } = require('./security');
const { generateMigrationReportMd, computeCompleteness } = require('./output');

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

  const audit = runSecurityAudit(absDir);
  fs.writeFileSync(path.join(absDir, 'SECURITY_REPORT.md'), generateSecurityReportMd(absDir, audit), 'utf8');

  if (options.verify) {
    fs.writeFileSync(path.join(absDir, 'MIGRATION_REPORT.md'), generateMigrationReportMd(state, audit), 'utf8');
    console.log(`Verification complete (no code modified). Security Gate: ${audit.gate}`);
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
  console.log(`Updated migration_state.json, MIGRATION_REPORT.md, and SECURITY_REPORT.md (Security Gate: ${audit.gate}).`);
}

module.exports = {
  cmdStatus,
  cmdRepair,
};
