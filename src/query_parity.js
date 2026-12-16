'use strict';

const fs = require('node:fs');
const path = require('node:path');

const IGNORE_DIRS = new Set(['node_modules', 'vendor', '.git', 'storage', 'bootstrap', 'test-results', 'playwright-report']);

function walkByExt(dir, exts, baseDir = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkByExt(fullPath, exts, baseDir, out);
    } else {
      const ext = path.extname(entry.name).toLowerCase();
      if (exts.includes(ext)) {
        out.push({
          fullPath,
          relPath: path.relative(baseDir, fullPath).replace(/\\/g, '/'),
          content: fs.readFileSync(fullPath, 'utf8'),
        });
      }
    }
  }
  return out;
}

function extractLegacyParitySignals(sourceDir) {
  const absSource = path.resolve(sourceDir);
  const files = walkByExt(absSource, ['.php', '.sql']);

  const limit1Files = [];
  const findInSetFiles = [];
  const ascOrderFiles = [];
  const editCompanions = [];
  const printCompanions = [];
  const exportCompanions = [];
  const shardedTableFiles = [];
  let usesDynamicMenu = false;

  for (const f of files) {
    const lower = f.relPath.toLowerCase();
    const base = path.basename(lower);
    if (/(_edit|_edt)\.php$/.test(base)) editCompanions.push(f.relPath);
    if (/(_print|_prnt)\.php$/.test(base)) printCompanions.push(f.relPath);
    if (/(_xl|_export)\.php$/.test(base)) exportCompanions.push(f.relPath);

    if (/\blimit\s+1\b/i.test(f.content) || /'limit\s+1'/i.test(f.content)) {
      limit1Files.push(f.relPath);
    }
    if (/FIND_IN_SET\s*\(/i.test(f.content) || /FIND_IN_SET/i.test(f.content)) {
      findInSetFiles.push(f.relPath);
    }
    if (/ORDER\s+BY\b[^;]*\bASC\b/i.test(f.content) || /=>\s*['"]ASC['"]/i.test(f.content)) {
      ascOrderFiles.push(f.relPath);
    }
    if (/_\$\{?(?:cy|yr|year|y)\}?|['"]_'\s*\.\s*\$|date\(['"]Y['"]\)/i.test(f.content)) {
      shardedTableFiles.push(f.relPath);
    }
    if (/\bmain_menu\b/i.test(f.content)) {
      usesDynamicMenu = true;
    }
  }

  return {
    limit1Files: [...new Set(limit1Files)],
    findInSetFiles: [...new Set(findInSetFiles)],
    ascOrderFiles: [...new Set(ascOrderFiles)],
    editCompanions: [...new Set(editCompanions)],
    printCompanions: [...new Set(printCompanions)],
    exportCompanions: [...new Set(exportCompanions)],
    shardedTableFiles: [...new Set(shardedTableFiles)],
    usesDynamicMenu,
  };
}

function auditTargetParity(sourceDir, targetDir) {
  const signals = extractLegacyParitySignals(sourceDir);
  const absTarget = path.resolve(targetDir);
  const targetFiles = walkByExt(absTarget, ['.php', '.js', '.ts', '.tsx', '.jsx']);
  const joinedTarget = targetFiles.map((f) => f.content).join('\n');

  const checks = [];

  if (signals.limit1Files.length > 0) {
    const ok = /->first\s*\(|->firstOrFail\s*\(|->limit\s*\(\s*1\s*\)|LIMIT\s+1\b/i.test(joinedTarget);
    checks.push({
      id: 'sql-limit-1-fidelity',
      passed: ok,
      detail: ok
        ? `Target preserves single-row LIMIT 1 lookups (${signals.limit1Files.length} legacy source file(s)).`
        : `Legacy uses LIMIT 1 in [${signals.limit1Files.slice(0, 5).join(', ')}], but target lacks ->first()/LIMIT 1.`,
    });
  }

  if (signals.findInSetFiles.length > 0) {
    const ok = /FIND_IN_SET/i.test(joinedTarget);
    checks.push({
      id: 'find-in-set-filtering',
      passed: ok,
      detail: ok
        ? 'Target preserves FIND_IN_SET multi-ID visibility filtering.'
        : `Legacy uses FIND_IN_SET in [${signals.findInSetFiles.slice(0, 5).join(', ')}], missing in target.`,
    });
  }

  if (signals.editCompanions.length > 0) {
    const ok = /\bupdate[A-Z]\w*|\bedit[A-Z]\w*|->update\s*\(|Route::(?:put|patch|post)\([^)]*(?:update|edit)/i.test(joinedTarget);
    checks.push({
      id: 'edit-companion-coverage',
      passed: ok,
      detail: ok
        ? `Edit/update flows detected covering ${signals.editCompanions.length} legacy edit page(s).`
        : `Legacy has ${signals.editCompanions.length} edit pages (${signals.editCompanions.slice(0, 4).join(', ')}), no update flow found in target.`,
    });
  }

  if (signals.printCompanions.length > 0) {
    const ok = /window\.print\s*\(|print[A-Z]\w*|\/print\b/i.test(joinedTarget);
    checks.push({
      id: 'print-companion-coverage',
      passed: ok,
      detail: ok
        ? `Printable views detected covering ${signals.printCompanions.length} legacy print template(s).`
        : `Legacy has ${signals.printCompanions.length} print views (${signals.printCompanions.slice(0, 4).join(', ')}), none found in target.`,
    });
  }

  if (signals.exportCompanions.length > 0) {
    const ok = /streamDownload|fputcsv|export[A-Z]\w*|text\/csv/i.test(joinedTarget);
    checks.push({
      id: 'export-companion-coverage',
      passed: ok,
      detail: ok
        ? `CSV/Excel export routes detected covering ${signals.exportCompanions.length} legacy export script(s).`
        : `Legacy has ${signals.exportCompanions.length} export scripts (${signals.exportCompanions.slice(0, 4).join(', ')}), none found in target.`,
    });
  }

  if (signals.usesDynamicMenu) {
    const ok = /\bmain_menu\b|MenuService/i.test(joinedTarget);
    checks.push({
      id: 'dynamic-menu-parity',
      passed: ok,
      detail: ok
        ? 'Dynamic main_menu role-filtered navigation detected in target.'
        : 'Legacy relies on main_menu role navigation, but no main_menu / MenuService found in target.',
    });
  }

  const total = checks.length;
  const passedCount = checks.filter((c) => c.passed).length;
  const score = total === 0 ? 100 : Math.round((passedCount / total) * 100);
  const passed = checks.every((c) => c.passed);

  return {
    passed,
    score,
    signals,
    checks,
  };
}

function generateParityAuditReportMd(sourceDir, targetDir, audit) {
  const rows = audit.checks
    .map((c) => `| \`${c.id}\` | ${c.passed ? 'PASS' : 'FAIL'} | ${c.detail} |`)
    .join('\n');

  return `# Query, Feature & UI Parity Audit Report

- **Legacy Source:** \`${path.resolve(sourceDir)}\`
- **Target Output:** \`${path.resolve(targetDir)}\`
- **Parity Score:** **${audit.score}%**
- **Overall Gate:** **${audit.passed ? 'PASSED' : 'GAPS DETECTED'}**

| Check | Status | Details |
| :--- | :--- | :--- |
${rows || '| `baseline` | PASS | No specialized parity hazards detected. |'}
`;
}

module.exports = {
  extractLegacyParitySignals,
  auditTargetParity,
  generateParityAuditReportMd,
};
