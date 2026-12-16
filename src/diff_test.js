'use strict';

const fs = require('node:fs');
const path = require('node:path');

function normalizeBody(text) {
  return text
    .replace(/name="_token"\s+value="[^"]+"/g, 'name="_token" value="TOKEN"')
    .replace(/\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/g, 'TIMESTAMP')
    .replace(/\s+/g, ' ')
    .trim();
}

function countTableRows(html) {
  const tbodyMatch = html.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
  const scope = tbodyMatch ? tbodyMatch[1] : html;
  const rows = scope.match(/<tr\b/gi);
  return rows ? rows.length : 0;
}

async function fetchEndpoint(baseUrl, routePath, method = 'GET', cookieHeader = '') {
  const url = new URL(routePath, baseUrl).toString();
  const headers = { 'X-Migrator-Shadow': '1' };
  if (cookieHeader) {
    headers.Cookie = cookieHeader;
  }
  const res = await fetch(url, {
    method,
    redirect: 'manual',
    headers,
  });
  const body = await res.text();
  return {
    status: res.status,
    location: res.headers.get('location') || '',
    contentType: res.headers.get('content-type') || '',
    tableRowCount: countTableRows(body),
    bodyNormalized: normalizeBody(body),
  };
}

async function runDifferentialTests({
  legacyUrl,
  targetUrl,
  routes,
  allowMutations = false,
  legacyCookie = '',
  targetCookie = '',
}) {
  const results = [];
  for (const item of routes) {
    const route = typeof item === 'string' ? { legacy: item, target: item, method: 'GET' } : item;
    const method = (route.method || 'GET').toUpperCase();

    if (method !== 'GET' && !allowMutations) {
      results.push({
        route: `${method} ${route.legacy} -> ${route.target}`,
        match: true,
        skipped: true,
        reason: 'Side-effect guard: non-GET route skipped without --allow-mutations',
      });
      continue;
    }

    const [leg, tgt] = await Promise.all([
      fetchEndpoint(legacyUrl, route.legacy, method, legacyCookie),
      fetchEndpoint(targetUrl, route.target, method, targetCookie),
    ]);

    const statusMatch = leg.status === tgt.status;
    const bodyMatch = leg.bodyNormalized === tgt.bodyNormalized;
    const rowCountMatch = leg.tableRowCount === tgt.tableRowCount;
    results.push({
      route: `${method} ${route.legacy} -> ${route.target}`,
      legacyStatus: leg.status,
      targetStatus: tgt.status,
      legacyRows: leg.tableRowCount,
      targetRows: tgt.tableRowCount,
      statusMatch,
      bodyMatch,
      rowCountMatch,
      match: statusMatch && (leg.status >= 300 || bodyMatch || (leg.tableRowCount > 0 && rowCountMatch)),
      skipped: false,
    });
  }

  const allMatched = results.every((r) => r.match);
  return { allMatched, results };
}

function generateDiffReportMd(legacyUrl, targetUrl, summary) {
  const rows = summary.results
    .map((r) =>
      r.skipped
        ? `| \`${r.route}\` | — | — | SKIPPED (${r.reason}) |`
        : `| \`${r.route}\` | ${r.legacyStatus} | ${r.targetStatus} | ${r.match ? 'MATCH' : 'MISMATCH'} |`
    )
    .join('\n');

  return `# Shadow & Differential Test Report

- **Legacy URL:** \`${legacyUrl}\`
- **Target URL:** \`${targetUrl}\`
- **Overall Result:** **${summary.allMatched ? 'PASSED' : 'MISMATCHES FOUND'}**

| Route | Legacy Status | Target Status | Result |
| :--- | :--- | :--- | :--- |
${rows}
`;
}

async function cmdDiffTest(options) {
  const absDir = path.resolve(options.dir || process.cwd());
  const statePath = path.join(absDir, 'migration_state.json');
  const state = fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : {};

  const legacyUrl = options.legacyUrl || state.legacy_url || 'http://localhost:8000';
  const targetUrl = options.targetUrl || state.target_url || 'http://localhost:8001';
  const routes = options.routes && options.routes.length > 0
    ? options.routes
    : [
        { legacy: '/login.php', target: '/login', method: 'GET' },
        { legacy: '/index.php', target: '/items', method: 'GET' },
      ];

  const summary = await runDifferentialTests({
    legacyUrl,
    targetUrl,
    routes,
    allowMutations: Boolean(options.allowMutations),
    legacyCookie: options.legacyCookie || '',
    targetCookie: options.targetCookie || '',
  });

  const md = generateDiffReportMd(legacyUrl, targetUrl, summary);
  fs.writeFileSync(path.join(absDir, 'DIFFERENTIAL_REPORT.md'), md, 'utf8');
  console.log(`Differential test complete: ${summary.allMatched ? 'PASSED' : 'MISMATCHES FOUND'} (saved DIFFERENTIAL_REPORT.md)`);
  if (!summary.allMatched) process.exit(1);
}

module.exports = {
  runDifferentialTests,
  generateDiffReportMd,
  cmdDiffTest,
};
