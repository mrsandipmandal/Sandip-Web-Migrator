'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { extractMicroSignals } = require('./query_extractor');

const IGNORE_DIRS = new Set(['node_modules', 'vendor', '.git', 'test-results', 'playwright-report', '.worktrees']);

function walkFiles(dir, baseDir = dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath, baseDir));
    } else {
      results.push({
        fullPath,
        relPath: path.relative(baseDir, fullPath).replace(/\\/g, '/'),
      });
    }
  }
  return results;
}

function extractSqlMetadata(content) {
  const tables = new Set();
  const primaryKeys = {};
  let hasZeroDateDefault = false;

  const blockRe = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"]?([a-zA-Z0-9_]+)[`"]?\s*\(([\s\S]*?)\)\s*[^;]*;/gi;
  let m;
  while ((m = blockRe.exec(content)) !== null) {
    const tbl = m[1];
    const body = m[2];
    tables.add(tbl);
    const pkMatch = body.match(/PRIMARY\s+KEY\s*\(\s*[`"]?([a-zA-Z0-9_]+)[`"]?\s*\)/i);
    if (pkMatch) {
      primaryKeys[tbl] = pkMatch[1];
    } else {
      const inlinePk = body.match(/[`"]?([a-zA-Z0-9_]+)[`"]?\s+[a-zA-Z0-9()]+\s+[^,\n]*\bPRIMARY\s+KEY\b/i);
      if (inlinePk) primaryKeys[tbl] = inlinePk[1];
    }
    if (/0000-00-00/.test(body)) {
      hasZeroDateDefault = true;
    }
  }
  return { tables: [...tables], primaryKeys, hasZeroDateDefault };
}

function extractSqlTables(content) {
  return extractSqlMetadata(content).tables;
}

function analyzePhpFile(relPath, content) {
  const includes = [];
  const incRe = /(?:require|require_once|include|include_once)\s*\(?\s*(?:__DIR__\s*\.\s*)?['"]\/?([^'"]+)['"]/g;
  let m;
  while ((m = incRe.exec(content)) !== null) {
    includes.push(m[1].replace(/^\//, ''));
  }

  const hasSession = /\$_SESSION|session_start\s*\(/i.test(content);
  const hasMd5 = /\bmd5\s*\(/i.test(content);
  const hasSql = /\b(mysqli_|PDO|SELECT\s+|INSERT\s+INTO|UPDATE\s+|DELETE\s+FROM)/i.test(content);
  const hasForm = /<form\b/i.test(content);

  const tables = new Set();
  const sqlTableRe = /\b(?:FROM|INTO|UPDATE|JOIN)\s+[`"]?([a-zA-Z0-9_]+)[`"]?/gi;
  while ((m = sqlTableRe.exec(content)) !== null) {
    const tbl = m[1].toLowerCase();
    if (!['set', 'values', 'where', 'select'].includes(tbl)) {
      tables.add(m[1]);
    }
  }

  return {
    relPath,
    includes,
    hasSession,
    hasMd5,
    hasSql,
    hasForm,
    tables: [...tables],
  };
}

function classifyModule(relPath, analysis) {
  const lower = relPath.toLowerCase();
  if (lower.endsWith('.sql') || lower === 'db.php' || lower.includes('config')) {
    return { name: 'database', priority: 1, wave: 1 };
  }
  if (lower.includes('login') || lower.includes('logout') || lower.includes('register') || lower === 'auth.php') {
    return { name: 'auth', priority: 2, wave: 2 };
  }
  return { name: 'core-crud', priority: 3, wave: 3 };
}

function discoverProject(sourceDir) {
  const absSource = path.resolve(sourceDir);
  if (!fs.existsSync(absSource) || !fs.statSync(absSource).isDirectory()) {
    throw new Error(`Source directory not found: ${absSource}`);
  }

  const files = walkFiles(absSource);
  const sqlTables = new Set();
  const primaryKeys = {};
  const riskFlags = [];
  const moduleMap = new Map();
  const traceability = [];

  for (const file of files) {
    const ext = path.extname(file.relPath).toLowerCase();
    if (!['.php', '.sql', '.js', '.ts', '.html'].includes(ext)) continue;

    const content = fs.readFileSync(file.fullPath, 'utf8');

    if (ext === '.sql') {
      const meta = extractSqlMetadata(content);
      for (const t of meta.tables) sqlTables.add(t);
      Object.assign(primaryKeys, meta.primaryKeys);
      if (meta.hasZeroDateDefault) {
        riskFlags.push(`Legacy 0000-00-00 date default in ${file.relPath} (convert to nullable/ISO dates)`);
      }
      if (/CREATE\s+(?:PROCEDURE|FUNCTION|TRIGGER)/i.test(content)) {
        riskFlags.push(`Stored procedure/trigger detected in ${file.relPath} (requires manual review)`);
      }
    }

    const analysis = ext === '.php' ? analyzePhpFile(file.relPath, content) : { includes: [], tables: [], hasMd5: false };
    if (analysis.hasMd5) {
      riskFlags.push(`Legacy MD5 password/hash usage in ${file.relPath} (upgrade to bcrypt/argon2)`);
    }

    const cls = classifyModule(file.relPath, analysis);
    if (!moduleMap.has(cls.name)) {
      moduleMap.set(cls.name, {
        name: cls.name,
        priority: cls.priority,
        wave: cls.wave,
        status: 'pending',
        legacy_files: [],
        db_tables: new Set(),
        e2e_spec: cls.name === 'database' ? 'tests/e2e/smoke.spec.ts' : `tests/e2e/${cls.name}.spec.ts`,
        retry_count: 0,
      });
    }

    const mod = moduleMap.get(cls.name);
    mod.legacy_files.push(file.relPath);
    for (const t of analysis.tables) mod.db_tables.add(t);

    traceability.push({
      source_file: file.relPath,
      module: cls.name,
      wave: cls.wave,
      dependencies: analysis.includes,
      db_tables: analysis.tables,
      target_equivalent: `pending (${cls.name})`,
      verified: false,
    });
  }

  const modules = [...moduleMap.values()]
    .sort((a, b) => a.priority - b.priority)
    .map((m) => ({
      name: m.name,
      priority: m.priority,
      status: m.status,
      legacy_files: m.legacy_files,
      db_tables: m.name === 'database' ? [...sqlTables] : [...m.db_tables],
      e2e_spec: m.e2e_spec,
      retry_count: m.retry_count,
    }));

  if (modules.length === 0) {
    throw new Error(`No supported source files (.php, .sql, .js, .ts, .html) found in ${absSource}`);
  }

  const microSignals = extractMicroSignals(absSource);

  return {
    project_name: path.basename(absSource),
    source_path: absSource,
    source_stack: 'procedural-php-mysql',
    sql_tables: [...sqlTables],
    primary_keys: primaryKeys,
    risk_flags: [...new Set(riskFlags)],
    micro_signals: microSignals,
    modules,
    traceability,
  };
}

module.exports = {
  discoverProject,
};
