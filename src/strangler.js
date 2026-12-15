'use strict';

const fs = require('node:fs');
const path = require('node:path');

function generateStranglerArtifacts(outputDir, state) {
  const stranglerDir = path.join(outputDir, 'strangler');
  fs.mkdirSync(stranglerDir, { recursive: true });

  const legacyUpstream = state.legacy_url || 'http://127.0.0.1:8000';
  const targetUpstream = state.target_url || 'http://127.0.0.1:8001';

  const routeBlocks = state.modules
    .filter((m) => m.name !== 'database')
    .map((m) => {
      const upstream = m.status === 'committed' ? '$target_app' : '$legacy_app';
      const prefix = m.name === 'auth' ? '/login' : '/items';
      return `    # Module: ${m.name} (status: ${m.status})
    location ^~ ${prefix} {
        proxy_pass ${upstream};
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }`;
    })
    .join('\n\n');

  const nginxConf = `# Sandip Web Migrator — Strangler Fig Routing Bridge
# Committed modules route to Target (${targetUpstream}); pending/blocked modules fall back to Legacy (${legacyUpstream}).

server {
    listen 8080;
    server_name localhost;

    set $legacy_app ${legacyUpstream};
    set $target_app ${targetUpstream};

${routeBlocks}

    location / {
        proxy_pass $legacy_app;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
`;

  const nginxPath = path.join(stranglerDir, 'nginx.conf');
  fs.writeFileSync(nginxPath, nginxConf, 'utf8');

  const worktreeLines = state.modules
    .map(
      (m) =>
        `# Owner: ${m.name} Agent | Files: ${m.legacy_files.join(', ')}\ngit worktree add -B "migrate/${m.name}" ".worktrees/${m.name}" HEAD`
    )
    .join('\n');

  const worktreeScriptPath = path.join(stranglerDir, 'worktrees.sh');
  fs.writeFileSync(
    worktreeScriptPath,
    `#!/usr/bin/env bash
set -euo pipefail

# Adaptive Parallel Agent Git Worktree Setup
mkdir -p .worktrees
${worktreeLines}
echo "Worktrees created under .worktrees/ with isolated module branches."
`,
    'utf8'
  );
  fs.chmodSync(worktreeScriptPath, 0o755);

  return { nginxPath, worktreeScriptPath };
}

module.exports = {
  generateStranglerArtifacts,
};
