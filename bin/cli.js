#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { discoverProject } = require('../src/discovery');
const {
  resolveOutputDir,
  generateRunbookReadme,
  generateMigrationPlanMd,
  generateMigrationReportMd,
} = require('../src/output');
const { runSecurityAudit, generateSecurityReportMd } = require('../src/security');
const { cmdStatus, cmdRepair } = require('../src/repair');
const { runWaveCodegen } = require('../src/codegen');
const { generateDatabaseVerificationArtifacts } = require('../src/db_engine');
const { generateStranglerArtifacts } = require('../src/strangler');
const { cmdDiffTest } = require('../src/diff_test');
const { auditTargetParity, generateParityAuditReportMd } = require('../src/query_parity');
const { buildMigrationMemory, writeMigrationMemory } = require('../src/memory');
const { applyUiThemeToLaravel } = require('../src/ui_themes');
const { inspectRuntimeReadiness } = require('../src/runtime_check');

const PKG_ROOT = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(PKG_ROOT, 'package.json'), 'utf8'));

const ASSET_FILES = ['SKILL.md', 'mcp-config.json'];
const ASSET_DIRS = ['schemas', 'templates', 'references'];

function printHelp() {
  console.log(`sandip-web-migrator v${pkg.version}

Usage:
  sandip-web-migrator init [--target <dir>]                  Install skill & MCP assets
  sandip-web-migrator migrate <source> [options]             Discover & initialize migration in a separate output dir
    --output <dir>                                           Custom output path (default: <source>-migrated)
    --target-stack <stack>                                   Target stack (default: laravel-13-react)
    --ui <bootstrap|tailwind|custom|legacy-parity>           UI template engine (default: bootstrap)
    --template-dir <path>                                    Custom HTML/CSS/Blade template directory for --ui custom
    --strategy <hybrid|strangler>                            Migration strategy (default: hybrid)
    --db-mode <schema-only|schema-and-data>                  Database mode (default: schema-only)
  sandip-web-migrator apply-ui --dir <t> --ui <theme>        Apply or switch Bootstrap/Tailwind/Custom UI template
  sandip-web-migrator runtime-check [--dir <t>]              Check PHP PDO drivers, .gitignore, and secret permissions
  sandip-web-migrator repair [options]                       Verify, repair, or rollback a migration
    --dir <path>                                             Migrated project directory (default: cwd)
    --module <name>                                          Repair specific module
    --failed-only                                            Repair only failed/blocked modules
    --missing-only                                           Target only missing/pending modules
    --verify                                                 Re-verify without modifying code
    --rollback                                               Rollback to last_checkpoint_commit
  sandip-web-migrator status [--dir <path>]                  Show migration & repair status
  sandip-web-migrator diff-test [options]                    Compare legacy vs target HTTP responses
    --dir <path>                                             Migrated project directory (default: cwd)
    --legacy-url <url>                                       Legacy server URL (default: http://localhost:8000)
    --target-url <url>                                       Target server URL (default: http://localhost:8001)
    --allow-mutations                                        Allow non-GET shadow requests (use with mocks only)
  sandip-web-migrator parity-audit --source <src> --dir <t>  Verify SQL LIMIT/ORDER, Edit/Print/Export & Menu parity
  sandip-web-migrator validate [file]                        Validate migration_state.json
  sandip-web-migrator doctor                                 Check local runtime prerequisites
  sandip-web-migrator --version                              Print version
  sandip-web-migrator --help                                 Show this help
`);
}

function getFlagValue(args, flag) {
  const idx = args.indexOf(flag);
  if (idx === -1) return null;
  if (!args[idx + 1] || args[idx + 1].startsWith('--')) {
    console.error(`Error: ${flag} requires a value.`);
    process.exit(1);
  }
  return args[idx + 1];
}

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

function cmdInit(args) {
  const ideTarget = getFlagValue(args, '--ide');
  if (ideTarget) {
    const pyRes = spawnSync('python3', ['-m', 'sandip_web_migrator.cli', 'init', '--ide', ideTarget], {
      cwd: PKG_ROOT,
      env: { ...process.env, PYTHONPATH: PKG_ROOT },
      stdio: 'inherit',
    });
    process.exit(pyRes.status ?? 1);
  }

  const customTarget = getFlagValue(args, '--target');
  const target = customTarget
    ? path.resolve(process.cwd(), customTarget)
    : path.resolve(process.cwd(), '.agents', 'skills', 'sandip-web-migrator');

  fs.mkdirSync(target, { recursive: true });
  for (const file of ASSET_FILES) {
    copyRecursive(path.join(PKG_ROOT, file), path.join(target, file));
  }
  for (const dir of ASSET_DIRS) {
    copyRecursive(path.join(PKG_ROOT, dir), path.join(target, dir));
  }

  console.log(`Installed sandip-web-migrator assets to: ${target}`);
  console.log('Next: merge mcp-config.json into your agent MCP config and set MIGRATOR_WORKSPACE & LEGACY_DB_DSN.');
}

function cmdMigrate(args) {
  const sourceArg = args.find((a) => !a.startsWith('--'));
  if (!sourceArg) {
    console.error('Error: migrate requires a <source> directory.');
    process.exit(1);
  }

  const customOutput = getFlagValue(args, '--output');
  const targetStack = getFlagValue(args, '--target-stack') || 'laravel-13-react';
  const uiTheme = getFlagValue(args, '--ui') || 'bootstrap';
  const templateDir = getFlagValue(args, '--template-dir') || '';
  const strategy = getFlagValue(args, '--strategy') || 'hybrid';
  const dbMode = getFlagValue(args, '--db-mode') || 'schema-only';

  const discovery = discoverProject(sourceArg);
  const outputDir = resolveOutputDir(sourceArg, customOutput);
  fs.mkdirSync(outputDir, { recursive: true });

  const state = {
    project_name: discovery.project_name,
    source_stack: discovery.source_stack,
    target_stack: targetStack,
    current_phase: 'discovery',
    legacy_url: 'http://localhost:8000',
    target_url: 'http://localhost:8001',
    last_checkpoint_commit: '',
    source_path: discovery.source_path,
    output_path: outputDir,
    strategy,
    db_mode: dbMode,
    ui_theme: uiTheme,
    ...(templateDir ? { template_dir: path.resolve(templateDir) } : {}),
    memory_file: 'MIGRATION_MEMORY.json',
    traceability: discovery.traceability,
    modules: discovery.modules,
  };

  fs.writeFileSync(path.join(outputDir, 'migration_state.json'), JSON.stringify(state, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(outputDir, 'MIGRATION_PLAN.md'), generateMigrationPlanMd(discovery, state), 'utf8');
  fs.writeFileSync(path.join(outputDir, 'README.md'), generateRunbookReadme(state), 'utf8');

  const memory = buildMigrationMemory(discovery, state);
  writeMigrationMemory(outputDir, memory);

  // Wave codegen, DB integrity artifacts, and optional Strangler proxy config
  runWaveCodegen(outputDir, state);
  generateDatabaseVerificationArtifacts(outputDir, state, discovery.primary_keys || {});
  if (strategy === 'strangler') {
    generateStranglerArtifacts(outputDir, state);
  }
  fs.writeFileSync(path.join(outputDir, 'migration_state.json'), JSON.stringify(state, null, 2) + '\n', 'utf8');

  const audit = runSecurityAudit(outputDir);
  fs.writeFileSync(path.join(outputDir, 'SECURITY_REPORT.md'), generateSecurityReportMd(outputDir, audit), 'utf8');
  fs.writeFileSync(path.join(outputDir, 'MIGRATION_REPORT.md'), generateMigrationReportMd(state, audit), 'utf8');

  console.log(JSON.stringify({
    source_project_path: state.source_path,
    migrated_project_path: state.output_path,
    ui_theme: state.ui_theme,
    migration_status: state.current_phase,
    total_modules: state.modules.length,
    memory_contracts: memory.checklist.length,
    security_gate: audit.gate,
    reports: ['MIGRATION_PLAN.md', 'MIGRATION_MEMORY.json', 'MIGRATION_REPORT.md', 'SECURITY_REPORT.md', 'README.md'],
  }, null, 2));
}

function cmdValidate(args) {
  const statePath = path.resolve(process.cwd(), args[0] || 'migration_state.json');
  if (!fs.existsSync(statePath)) {
    console.error(`Error: State file not found: ${statePath}`);
    process.exit(1);
  }

  let state;
  try {
    state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  } catch (err) {
    console.error(`Error: Invalid JSON in ${statePath}: ${err.message}`);
    process.exit(1);
  }

  const requiredTop = [
    'project_name',
    'source_stack',
    'target_stack',
    'current_phase',
    'legacy_url',
    'target_url',
    'last_checkpoint_commit',
    'modules',
  ];
  const validPhases = new Set(['discovery', 'baseline_e2e', 'migrating', 'completed', 'completed_with_issues', 'blocked']);
  const validStatuses = new Set(['pending', 'in_progress', 'tested', 'committed', 'blocked']);
  const errors = [];

  for (const key of requiredTop) {
    if (!(key in state)) errors.push(`Missing required top-level field: ${key}`);
  }
  if (state.current_phase && !validPhases.has(state.current_phase)) {
    errors.push(`Invalid current_phase: ${state.current_phase}`);
  }
  if (!Array.isArray(state.modules) || state.modules.length === 0) {
    errors.push('modules must be a non-empty array.');
  } else {
    state.modules.forEach((mod, i) => {
      const reqMod = ['name', 'priority', 'status', 'legacy_files', 'db_tables', 'e2e_spec', 'retry_count'];
      for (const k of reqMod) {
        if (!(k in mod)) errors.push(`modules[${i}] missing field: ${k}`);
      }
      if (mod.status && !validStatuses.has(mod.status)) {
        errors.push(`modules[${i}] invalid status: ${mod.status}`);
      }
      if (typeof mod.retry_count === 'number' && (mod.retry_count < 0 || mod.retry_count > 5)) {
        errors.push(`modules[${i}] retry_count must be between 0 and 5 (got ${mod.retry_count})`);
      }
    });
  }

  if (errors.length > 0) {
    console.error('Validation failed:');
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }

  console.log(`Valid migration_state.json (${state.modules.length} module(s), phase: ${state.current_phase}).`);
}

function checkBin(cmd, args = ['--version']) {
  const res = spawnSync(cmd, args, { encoding: 'utf8' });
  if (res.error) return null;
  return (res.stdout || res.stderr || 'installed').trim().split('\n')[0];
}

function cmdDoctor() {
  const tools = [
    ['node', ['--version']],
    ['npx', ['--version']],
    ['git', ['--version']],
    ['php', ['--version']],
    ['composer', ['--version']],
  ];
  console.log('Checking prerequisites:');
  for (const [cmd, args] of tools) {
    const out = checkBin(cmd, args);
    console.log(`  ${out ? '[OK]' : '[MISSING]'} ${cmd}${out ? `: ${out}` : ''}`);
  }
}

const [, , command, ...rest] = process.argv;

if (!command || command === '--help' || command === '-h') {
  printHelp();
} else if (command === '--version' || command === '-v') {
  console.log(pkg.version);
} else if (command === 'init') {
  cmdInit(rest);
} else if (command === 'migrate') {
  cmdMigrate(rest);
} else if (command === 'repair') {
  cmdRepair({
    dir: getFlagValue(rest, '--dir'),
    module: getFlagValue(rest, '--module'),
    failedOnly: rest.includes('--failed-only'),
    missingOnly: rest.includes('--missing-only'),
    verify: rest.includes('--verify'),
    rollback: rest.includes('--rollback'),
  });
} else if (command === 'status') {
  cmdStatus(getFlagValue(rest, '--dir'));
} else if (command === 'diff-test') {
  cmdDiffTest({
    dir: getFlagValue(rest, '--dir'),
    legacyUrl: getFlagValue(rest, '--legacy-url'),
    targetUrl: getFlagValue(rest, '--target-url'),
    legacyCookie: getFlagValue(rest, '--legacy-cookie'),
    targetCookie: getFlagValue(rest, '--target-cookie'),
    allowMutations: rest.includes('--allow-mutations'),
  }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
} else if (command === 'apply-ui') {
  const dir = path.resolve(getFlagValue(rest, '--dir') || process.cwd());
  const uiTheme = getFlagValue(rest, '--ui') || 'bootstrap';
  const templateDir = getFlagValue(rest, '--template-dir') || '';
  const statePath = path.join(dir, 'migration_state.json');
  const state = fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : { project_name: path.basename(dir) };
  state.ui_theme = uiTheme;
  if (templateDir) state.template_dir = path.resolve(templateDir);
  const files = applyUiThemeToLaravel(dir, state);
  if (fs.existsSync(statePath)) fs.writeFileSync(statePath, JSON.stringify(state, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({ ui_theme: uiTheme, generated_files: files }, null, 2));
} else if (command === 'runtime-check') {
  const dir = path.resolve(getFlagValue(rest, '--dir') || process.cwd());
  const report = inspectRuntimeReadiness(dir);
  console.log(JSON.stringify(report, null, 2));
  if (!report.passed) process.exit(1);
} else if (command === 'parity-audit') {
  const source = getFlagValue(rest, '--source');
  const dir = getFlagValue(rest, '--dir') || process.cwd();
  if (!source) {
    console.error('Error: --source <path> is required for parity-audit.');
    process.exit(1);
  }
  const audit = auditTargetParity(source, dir);
  const reportPath = path.join(path.resolve(dir), 'PARITY_AUDIT_REPORT.md');
  fs.writeFileSync(reportPath, generateParityAuditReportMd(source, dir, audit), 'utf8');
  console.log(JSON.stringify({ parity_score: audit.score, passed: audit.passed, report: reportPath, checks: audit.checks }, null, 2));
  if (!audit.passed) process.exit(1);
} else if (command === 'mcp') {
  const pyRes = spawnSync('python3', ['-m', 'sandip_web_migrator.mcp_server'], {
    env: { ...process.env, PYTHONPATH: PKG_ROOT },
    stdio: 'inherit',
  });
  process.exit(pyRes.status ?? 1);
} else if (command === 'validate') {
  cmdValidate(rest);
} else if (command === 'doctor') {
  cmdDoctor();
} else {
  console.error(`Unknown command: ${command}`);
  printHelp();
  process.exit(1);
}
