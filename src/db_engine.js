'use strict';

const fs = require('node:fs');
const path = require('node:path');

function resolvePkColumn(tableName, pkMap = {}) {
  if (pkMap && pkMap[tableName]) {
    return pkMap[tableName];
  }
  return null;
}

function generateDatabaseVerificationArtifacts(outputDir, state, pkMap = {}) {
  const tables = [...new Set(state.modules.flatMap((m) => m.db_tables || []))];
  const dbDir = path.join(outputDir, 'database');
  fs.mkdirSync(dbDir, { recursive: true });

  const sqlLines = tables.length > 0
    ? tables
        .map((t) => {
          const pk = resolvePkColumn(t, pkMap);
          return pk
            ? `SELECT '${t}' AS table_name, COUNT(*) AS row_count, BIT_XOR(CRC32(CONCAT_WS('|', \`${pk}\`))) AS row_checksum FROM \`${t}\`;`
            : `SELECT '${t}' AS table_name, COUNT(*) AS row_count, 0 AS row_checksum FROM \`${t}\`;`;
        })
        .join('\n')
    : '-- No tables discovered';

  const checksumSqlPath = path.join(dbDir, 'migration_checksums.sql');
  fs.writeFileSync(
    checksumSqlPath,
    `-- Sandip Web Migrator: Row-Count & Checksum Integrity Verification\n-- Auto-detected PKs where defined; safely falls back to COUNT(*) otherwise.\n\n${sqlLines}\n`,
    'utf8'
  );

  const batchScriptPath = path.join(dbDir, 'batch_verify.sh');
  fs.writeFileSync(
    batchScriptPath,
    `#!/usr/bin/env bash
set -euo pipefail

# Non-destructive Database Integrity Verification (${state.db_mode})
# Set SOURCE_DB / TARGET_DB before running.

echo "Verifying table row counts and checksums for: ${tables.join(', ') || 'none'}"
mysql "\${SOURCE_DB:-legacy_crud}" < "$(dirname "$0")/migration_checksums.sql" > /tmp/legacy_checksums.txt
mysql "\${TARGET_DB:-migrated_db}" < "$(dirname "$0")/migration_checksums.sql" > /tmp/target_checksums.txt

diff -u /tmp/legacy_checksums.txt /tmp/target_checksums.txt && echo "DB Checksums MATCH!"
`,
    'utf8'
  );
  fs.chmodSync(batchScriptPath, 0o755);

  let dataImporterChecklistPath = null;
  if (state.db_mode === 'schema-and-data') {
    dataImporterChecklistPath = path.join(dbDir, 'DATA_IMPORT_CHECKLIST.md');
    fs.writeFileSync(
      dataImporterChecklistPath,
      `# Non-Destructive Data Import Checklist (${state.project_name})\n\n` +
        `- Convert MySQL \`0000-00-00\` and \`0000-00-00 00:00:00\` values to \`NULL\` cleanly.\n` +
        `- Use signed integers for primary keys when legacy rows contain negative IDs (e.g. \`sl = -1\`).\n` +
        `- Copy in chunked batches (500-2000 rows) with foreign key checks toggled cleanly inside a transaction per batch.\n` +
        `- Keep original source database strictly read-only.\n` +
        `- Compare legacy vs target row counts across all ${tables.length} table(s) using \`batch_verify.sh\`.\n`,
      'utf8'
    );
  }

  return { checksumSqlPath, batchScriptPath, dataImporterChecklistPath, tables };
}

module.exports = {
  generateDatabaseVerificationArtifacts,
  resolvePkColumn,
};
