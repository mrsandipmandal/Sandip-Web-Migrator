'use strict';

const fs = require('node:fs');
const path = require('node:path');

function buildMigrationMemory(discovery, state) {
  const sig = discovery.micro_signals || {};
  const auth = sig.authSignals || {};
  const ui = sig.uiWidgets || {};
  const checklist = [];

  if (auth.uses_md5) {
    checklist.push({
      id: 'auth-md5-upgrade',
      category: 'security',
      rule: 'Support legacy MD5 login verification once with transparent Hash::make() bcrypt upgrade.',
      source_hint: 'main_signup.pass / md5()',
      verified: false,
    });
  }
  if (auth.uses_mpass) {
    checklist.push({
      id: 'auth-mpass-gate',
      category: 'auth',
      rule: 'Preserve secondary Master Password (mpass) verification before sensitive financial/commission reports.',
      source_hint: 'mpass verification',
      verified: false,
    });
  }
  if (auth.uses_captcha) {
    checklist.push({
      id: 'auth-captcha',
      category: 'security',
      rule: 'Preserve login Captcha challenge (single-use session code + image/text).',
      source_hint: 'captcha/capcha',
      verified: false,
    });
  }
  if (auth.uses_google_drive || (sig.credentialFiles || []).length > 0) {
    checklist.push({
      id: 'google-drive-csp',
      category: 'integration',
      rule: 'Keep credentials.json/token.json mode 0600 gitignored and allow drive.google.com + *.googleusercontent.com in CSP img-src.',
      source_hint: (sig.credentialFiles || []).join(', ') || 'Google Drive',
      verified: false,
    });
  }
  if ((sig.statusConventions || []).length > 0) {
    checklist.push({
      id: 'status-polarity',
      category: 'database',
      rule: 'Verify inverted legacy status polarity (0=Active/Pending vs 1=Inactive/Booked, actnum=0) on every toggle & query.',
      source_hint: 'stat / actnum flags',
      verified: false,
    });
  }
  for (const sc of (sig.sqlContracts || []).slice(0, 20)) {
    const cid = `sql-${sc.type.toLowerCase()}-${sc.file.replace(/[^a-zA-Z0-9]+/g, '-')}`;
    if (!checklist.some((c) => c.id === cid)) {
      checklist.push({
        id: cid,
        category: 'sql-parity',
        rule: sc.rule,
        source_hint: sc.file,
        verified: false,
      });
    }
  }
  if (ui.marquee) {
    checklist.push({
      id: 'ui-marquee',
      category: 'ui',
      rule: 'Render single-item horizontal scrolling ticker (CSS marquee) respecting legacy LIMIT 1 order.',
      source_hint: 'marquee ticker',
      verified: false,
    });
  }
  if (ui.image_modal) {
    checklist.push({
      id: 'ui-image-modal',
      category: 'ui',
      rule: 'Provide click-to-preview modal lightbox on image thumbnails.',
      source_hint: 'modal image preview',
      verified: false,
    });
  }
  if (ui.dynamic_menu) {
    checklist.push({
      id: 'ui-dynamic-menu',
      category: 'ui',
      rule: 'Render role-filtered main_menu tree collapsed by default (expand active branch only), without duplicating hardcoded menus.',
      source_hint: 'main_menu + left_bar',
      verified: false,
    });
  }

  return {
    project_name: state.project_name,
    generated_at: new Date().toISOString(),
    ui_preferences: {
      ui_theme: state.ui_theme || 'bootstrap',
      template_dir: state.template_dir || '',
      sidebar_mode: ui.dynamic_menu ? 'collapsed_dynamic_only' : 'standard',
      marquee: Boolean(ui.marquee),
      image_modal: Boolean(ui.image_modal),
      date_filters: Boolean(ui.date_filters),
      pagination: Boolean(ui.pagination),
      print_views: ui.print_views || [],
      csv_exports: ui.csv_exports || [],
      edit_pages: ui.edit_pages || [],
    },
    status_conventions: sig.statusConventions || [],
    auth_and_portals: {
      portals: sig.portals || [],
      ...auth,
    },
    sql_contracts: sig.sqlContracts || [],
    integrations_and_assets: {
      credential_files: sig.credentialFiles || [],
      static_assets: sig.staticAssets || [],
      csp_img_src_required: auth.uses_google_drive ? ['https://drive.google.com', 'https://*.googleusercontent.com'] : [],
    },
    formulas_and_generators: sig.formulas || [],
    runtime_hints: {
      clear_cache_before_tests: true,
      optimize_after_edits: true,
      check_pdo_drivers: true,
      zero_date_nullable: true,
    },
    checklist,
  };
}

function writeMigrationMemory(outputDir, memory) {
  const outPath = path.join(path.resolve(outputDir), 'MIGRATION_MEMORY.json');
  fs.writeFileSync(outPath, JSON.stringify(memory, null, 2) + '\n', 'utf8');
  return outPath;
}

module.exports = {
  buildMigrationMemory,
  writeMigrationMemory,
};
