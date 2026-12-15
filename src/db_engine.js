'use strict';

const fs = require('node:fs');
const path = require('node:path');

function generateDatabaseVerificationArtifacts(outputDir, state) {
  const tables = [...new Set(state.modules.flatMap((m) => m.db_tables || []))];
  const dbDir = path.join(outputDir, 'database');
  fs.mkdirSync(dbDir, { recursive: true });

  const sqlLines = tables.length > 0
    ? tables
        .map(
          (t) =>
            `SELECT '${t}' AS table_name, COUNT(*) AS row_count, BIT_XOR(CRC32(CONCAT_WS('|', id))) AS row_checksum FROM \`${t}\`;`
        )
        .join('\n')
    : '-- No tables discovered';

  const checksumSqlPath = path.join(dbDir, 'migration_checksums.sql');
  fs.writeFileSync(
    checksumSqlPath,
    `-- Sandip Web Migrator: Row-Count & Checksum Integrity Verification\n-- Run on both legacy and target databases and compare results.\n\n${sqlLines}\n`,
    'utf8'
  );

  const batchScriptPath = path.join(dbDir, 'batch_verify.sh');
  fs.writeFileSync(
    batchScriptPath,
    `#!/usr/bin/env bash
set -euo pipefail

# Non-destructive Database Integrity Verification (${state.db_mode})
# Set SOURCE_DSN / TARGET_DSN or MYSQL_PWD before running.

echo "Verifying table row counts and checksums for: ${tables.join(', ') || 'none'}"
mysql "\${SOURCE_DB:-legacy_crud}" < "$(dirname "$0")/migration_checksums.sql" > /tmp/legacy_checksums.txt
mysql "\${TARGET_DB:-migrated_db}" < "$(dirname "$0")/migration_checksums.sql" > /tmp/target_checksums.txt

diff -u /tmp/legacy_checksums.txt /tmp/target_checksums.txt && echo "DB Checksums MATCH!"
`,
    'utf8'
  );
  fs.chmodSync(batchScriptPath, 0o755);

  return { checksumSqlPath, batchScriptPath, tables };
}

module.exports = {
  generateDatabaseVerificationArtifacts,
};
