#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const PKG_ROOT = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(PKG_ROOT, 'package.json'), 'utf8'));

const ASSET_FILES = ['SKILL.md', 'mcp-config.json'];
const ASSET_DIRS = ['schemas', 'templates', 'references'];

function printHelp() {
  console.log(`sandip-web-migrator v${pkg.version}

Usage:
  sandip-web-migrator init [--target <dir>]   Install skill & MCP assets (default: ./.agents/skills/sandip-web-migrator)
  sandip-web-migrator validate [file]       Validate migration_state.json against schema
  sandip-web-migrator doctor                Check local runtime prerequisites (node, git, php, composer)
  sandip-web-migrator --version             Print version
  sandip-web-migrator --help                Show this help
`);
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
  let target = path.resolve(process.cwd(), '.agents', 'skills', 'sandip-web-migrator');
  const idx = args.indexOf('--target');
  if (idx !== -1) {
    if (!args[idx + 1]) {
      console.error('Error: --target requires a directory path.');
      process.exit(1);
    }
    target = path.resolve(process.cwd(), args[idx + 1]);
  }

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
  const validPhases = new Set(['discovery', 'baseline_e2e', 'migrating', 'completed', 'blocked']);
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
} else if (command === 'validate') {
  cmdValidate(rest);
} else if (command === 'doctor') {
  cmdDoctor();
} else {
  console.error(`Unknown command: ${command}`);
  printHelp();
  process.exit(1);
}
