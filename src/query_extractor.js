'use strict';

const fs = require('node:fs');
const path = require('node:path');

const IGNORE_DIRS = new Set(['node_modules', 'vendor', '.git', 'test-results', 'playwright-report', '.worktrees']);

function walkSourceFiles(dir, baseDir = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkSourceFiles(fullPath, baseDir, out);
    } else {
      out.push({
        fullPath,
        relPath: path.relative(baseDir, fullPath).replace(/\\/g, '/'),
        ext: path.extname(entry.name).toLowerCase(),
      });
    }
  }
  return out;
}

function extractSqlMicroDetails(relPath, content) {
  const contracts = [];
  if (/\blimit\s+1\b/i.test(content) || /'limit\s+1'/i.test(content)) {
    contracts.push({
      file: relPath,
      type: 'LIMIT_1',
      rule: 'Single-row query (LIMIT 1); use ->first() / LIMIT 1, never widen to unbounded ->get().',
    });
  }
  if (/FIND_IN_SET\s*\(/i.test(content) || /FIND_IN_SET/i.test(content)) {
    contracts.push({
      file: relPath,
      type: 'FIND_IN_SET',
      rule: 'Preserve comma-separated FIND_IN_SET visibility filter with parenthesized OR/AND precedence.',
    });
  }
  if (/ORDER\s+BY\b[^;]*\bASC\b/i.test(content) || /=>\s*['"]ASC['"]/i.test(content)) {
    contracts.push({
      file: relPath,
      type: 'ORDER_ASC',
      rule: 'Preserve explicit ascending (FIFO) ordering where legacy queries use ASC.',
    });
  }
  if (/ORDER\s+BY\b[^;]*\bDESC\b/i.test(content) || /=>\s*['"]DESC['"]/i.test(content)) {
    contracts.push({
      file: relPath,
      type: 'ORDER_DESC',
      rule: 'Preserve explicit descending (LIFO) ordering where legacy queries use DESC.',
    });
  }
  const shardMatch = content.match(/([a-zA-Z0-9_]+)_\$\{?(?:cy|yr|year|y)\}?|['"]([a-zA-Z0-9_]+)_['"]\s*\.\s*\$/i);
  if (shardMatch) {
    contracts.push({
      file: relPath,
      type: 'SHARDED_YEAR_TABLE',
      table_prefix: shardMatch[1] || shardMatch[2] || 'dynamic',
      rule: 'Year-sharded table detected; implement DynamicTableResolver with year switcher.',
    });
  }
  return contracts;
}

function extractMicroSignals(sourceDir) {
  const absSource = path.resolve(sourceDir);
  const allFiles = walkSourceFiles(absSource);

  const sqlContracts = [];
  const portals = new Set();
  const statusConventions = [];
  const formulas = [];
  const staticAssets = [];
  const credentialFiles = [];
  const uiWidgets = {
    marquee: false,
    image_modal: false,
    print_views: [],
    csv_exports: [],
    edit_pages: [],
    date_filters: false,
    pagination: false,
    dynamic_menu: false,
    conditional_file_upload: false,
  };
  const authSignals = {
    uses_md5: false,
    uses_mpass: false,
    uses_captcha: false,
    uses_bruteforce_lock: false,
    dual_stat_actnum: false,
    uses_userlevel: false,
    uses_google_drive: false,
  };

  for (const f of allFiles) {
    const base = path.basename(f.relPath);
    const lower = f.relPath.toLowerCase();

    if (/\.(pdf|xlsx|xls|png|jpg|jpeg|gif|svg|ico)$/i.test(base)) {
      staticAssets.push(f.relPath);
      continue;
    }
    if (/(?:credentials|token)\.json$/i.test(base)) {
      credentialFiles.push(f.relPath);
      continue;
    }
    if (!['.php', '.sql', '.js', '.ts', '.html'].includes(f.ext)) {
      continue;
    }

    const content = fs.readFileSync(f.fullPath, 'utf8');

    if (f.relPath.includes('/')) {
      const top = f.relPath.split('/')[0];
      if (!['assets', 'dist', 'plugins', 'bower_components', 'css', 'js', 'pic', 'docs'].includes(top.toLowerCase())) {
        portals.add(top);
      }
    }

    sqlContracts.push(...extractSqlMicroDetails(f.relPath, content));

    if (/\bmd5\s*\(/i.test(content)) authSignals.uses_md5 = true;
    if (/\bmpass\b/i.test(content)) authSignals.uses_mpass = true;
    if (/captcha|capcha/i.test(content)) authSignals.uses_captcha = true;
    if (/numloginfail|lastloginfail/i.test(content)) authSignals.uses_bruteforce_lock = true;
    if (/\bactnum\b/i.test(content)) authSignals.dual_stat_actnum = true;
    if (/\buserlevel\b/i.test(content)) authSignals.uses_userlevel = true;
    if (/drive\.google\.com|Google_Service_Drive|GoogleDriveService/i.test(content)) {
      authSignals.uses_google_drive = true;
    }

    if (/\$stat\w*\s*==\s*['"]?0['"]?[^;\n]*Active|\bstat\b[^;\n]*['"]0['"]\s*\)\s*\{?\s*[^}]*Activate/i.test(content) || /\bstat['"]?\s*\]?\s*==\s*['"]?0/i.test(content)) {
      if (!statusConventions.some((s) => s.column === 'stat' && s.meaning === '0=Active/Pending, 1=Deactivated/Booked')) {
        statusConventions.push({
          file: f.relPath,
          column: 'stat',
          meaning: '0=Active/Pending, 1=Deactivated/Booked, 2=Done, -1=Rejected/Cancelled (verify per table!)',
        });
      }
    }

    if (/<marquee\b/i.test(content)) uiWidgets.marquee = true;
    if (/data-toggle=["']modal["']|data-bs-toggle=["']modal["']|\$\(["']#modal/i.test(content)) uiWidgets.image_modal = true;
    if (/(_print|_prnt)\.php$/i.test(base) || /window\.print\s*\(/i.test(content)) uiWidgets.print_views.push(f.relPath);
    if (/(_xl|_export)\.php$/i.test(base) || /text\/csv|fputcsv/i.test(content)) uiWidgets.csv_exports.push(f.relPath);
    if (/(_edit|_edt)\.php$/i.test(base)) uiWidgets.edit_pages.push(f.relPath);
    if (/\bfdate\b|\btdate\b|\bfdt\b|\btdt\b/i.test(content)) uiWidgets.date_filters = true;
    if (/\bpno\b|\bps\b|Showing\s+.*entries/i.test(content)) uiWidgets.pagination = true;
    if (/\bmain_menu\b/i.test(content)) uiWidgets.dynamic_menu = true;
    if (/\bimg_req\b/i.test(content)) uiWidgets.conditional_file_upload = true;

    if (/Numbers_Words|toWords\s*\(/i.test(content) && !formulas.some((x) => x.name === 'indian_currency_words')) {
      formulas.push({ file: f.relPath, name: 'indian_currency_words', rule: 'Preserve Indian Rupee amount-in-words helper on printed invoices/statements.' });
    }
    if (/CGST|SGST|18%|tdsper/i.test(content) && !formulas.some((x) => x.name === 'tax_gst_tds_math')) {
      formulas.push({ file: f.relPath, name: 'tax_gst_tds_math', rule: 'Preserve exact TDS cutoff percentages (e.g. 2% vs 5%) and 18% GST base split (SGST 9% + CGST 9%).' });
    }
    if (/base64_decode\s*\(/i.test(content) && !formulas.some((x) => x.name === 'base64_identifiers')) {
      formulas.push({ file: f.relPath, name: 'base64_identifiers', rule: 'Legacy links pass base64-encoded record IDs; use clean validated route IDs cleanly.' });
    }
  }

  return {
    portals: [...portals],
    authSignals,
    statusConventions,
    sqlContracts,
    formulas,
    staticAssets: staticAssets.slice(0, 100),
    credentialFiles,
    uiWidgets,
  };
}

module.exports = {
  extractMicroSignals,
  extractSqlMicroDetails,
};
