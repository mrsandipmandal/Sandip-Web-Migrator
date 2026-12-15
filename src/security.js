'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const IGNORE_DIRS = new Set(['node_modules', 'vendor', '.git', 'test-results', 'playwright-report']);
const CODE_EXTS = new Set(['.php', '.js', '.ts', '.tsx', '.jsx', '.blade.php', '.env', '.example']);

function collectFiles(dir, baseDir = dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFiles(full, baseDir));
    } else {
      const rel = path.relative(baseDir, full).replace(/\\/g, '/');
      if (CODE_EXTS.has(path.extname(entry.name)) || entry.name.startsWith('.env')) {
        out.push({ full, rel });
      }
    }
  }
  return out;
}

function scanStaticVulnerabilities(targetDir) {
  const findings = [];
  const files = collectFiles(targetDir);

  for (const file of files) {
    const base = path.basename(file.rel);
    if (base === '.env') {
      findings.push({
        severity: 'Critical',
        category: 'Secrets Exposure',
        file: file.rel,
        detail: 'Live .env file present in output directory; ensure it is gitignored and not committed.',
      });
    }

    const content = fs.readFileSync(file.full, 'utf8');
    const lines = content.split('\n');

    lines.forEach((line, idx) => {
      const lineNo = idx + 1;
      if (/(?:api_key|secret_key|password|token)\s*=\s*['"][^'"]{8,}['"]/i.test(line) && !base.includes('.example')) {
        findings.push({
          severity: 'Critical',
          category: 'Hardcoded Secret',
          file: `${file.rel}:${lineNo}`,
          detail: 'Potential hardcoded credential or API key detected.',
        });
      }
      if (/\bmd5\s*\(\s*\$_(?:POST|REQUEST|GET)|password_md5/i.test(line)) {
        findings.push({
          severity: 'High',
          category: 'Weak Cryptography',
          file: `${file.rel}:${lineNo}`,
          detail: 'Legacy MD5 password hashing detected; upgrade to bcrypt/argon2.',
        });
      }
      if (/\{!!\s*\$|dangerouslySetInnerHTML/i.test(line)) {
        findings.push({
          severity: 'High',
          category: 'Potential XSS',
          file: `${file.rel}:${lineNo}`,
          detail: 'Unescaped HTML output detected; verify sanitization or use escaped output.',
        });
      }
      if (/DB::(?:select|statement)\s*\(\s*["'][^"']*\$|mysqli_query\s*\([^)]*\$_(?:GET|POST|REQUEST)/i.test(line)) {
        findings.push({
          severity: 'Critical',
          category: 'SQL Injection',
          file: `${file.rel}:${lineNo}`,
          detail: 'Unparameterized SQL query with interpolated variable.',
        });
      }
      if (/APP_DEBUG\s*=\s*true/i.test(line) && base === '.env.example') {
        findings.push({
          severity: 'Medium',
          category: 'Configuration',
          file: `${file.rel}:${lineNo}`,
          detail: 'APP_DEBUG=true in .env.example; ensure production sets APP_DEBUG=false.',
        });
      }
    });
  }

  return findings;
}

function runDependencyAudit(targetDir) {
  const notes = [];
  if (fs.existsSync(path.join(targetDir, 'composer.lock'))) {
    const res = spawnSync('composer', ['audit', '--format=plain', '--no-interaction'], {
      cwd: targetDir,
      encoding: 'utf8',
    });
    notes.push(`composer audit: ${res.status === 0 ? 'PASSED' : 'ISSUES FOUND'}`);
  }
  if (fs.existsSync(path.join(targetDir, 'package-lock.json'))) {
    const res = spawnSync('npm', ['audit', '--audit-level=high'], {
      cwd: targetDir,
      encoding: 'utf8',
    });
    notes.push(`npm audit: ${res.status === 0 ? 'PASSED' : 'ISSUES FOUND'}`);
  }
  return notes;
}

function runSecurityAudit(targetDir) {
  const absTarget = path.resolve(targetDir);
  const findings = scanStaticVulnerabilities(absTarget);
  const depNotes = runDependencyAudit(absTarget);

  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of findings) {
    const key = f.severity.toLowerCase();
    if (key in counts) counts[key] += 1;
  }

  const gate = counts.critical === 0 && counts.high === 0 ? 'PASSED' : 'FAILED';
  return { gate, counts, findings, depNotes };
}

function generateSecurityReportMd(targetDir, audit) {
  const rows =
    audit.findings.length > 0
      ? audit.findings
          .map((f) => `| **${f.severity}** | ${f.category} | \`${f.file}\` | ${f.detail} |`)
          .join('\n')
      : '| **None** | — | — | No static security vulnerabilities detected. |';

  const depSection =
    audit.depNotes.length > 0
      ? audit.depNotes.map((n) => `- ${n}`).join('\n')
      : '- No `composer.lock` or `package-lock.json` present yet (run dependency audit after installing target packages).';

  return `# Security & Vulnerability Report

- **Target Directory:** \`${path.resolve(targetDir)}\`
- **Security Gate:** **${audit.gate}**
- **Summary:** Critical: ${audit.counts.critical} | High: ${audit.counts.high} | Medium: ${audit.counts.medium} | Low: ${audit.counts.low}

---

## Dependency Audit

${depSection}

---

## Static & Configuration Findings

| Severity | Category | Location | Details |
| :--- | :--- | :--- | :--- |
${rows}
`;
}

module.exports = {
  runSecurityAudit,
  generateSecurityReportMd,
};
