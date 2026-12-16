"""Tests for Sandip-Web-Migrator Python engine, micro-detail extractor, UI templates, and stdio MCP server."""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from sandip_web_migrator.engine import apply_ui_template, audit_target_parity, discover_micro_signals, inspect_runtime_readiness
from sandip_web_migrator.ide_setup import setup_ide_integrations
from sandip_web_migrator.mcp_server import handle_jsonrpc_request

REPO_ROOT = Path(__file__).resolve().parent.parent


class PythonMigratorTest(unittest.TestCase):
    def test_mcp_initialize_and_tools_list(self) -> None:
        init_resp = handle_jsonrpc_request({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}})
        assert init_resp is not None
        self.assertEqual(init_resp["result"]["serverInfo"]["name"], "sandip-web-migrator")

        list_resp = handle_jsonrpc_request({"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}})
        assert list_resp is not None
        tool_names = {t["name"] for t in list_resp["result"]["tools"]}
        self.assertTrue({"swm_discover", "swm_migrate", "swm_memory", "swm_apply_ui_template", "swm_parity_audit", "swm_runtime_check"}.issubset(tool_names))

    def test_mcp_discover_and_ui_template_application(self) -> None:
        with tempfile.TemporaryDirectory() as src_tmp, tempfile.TemporaryDirectory() as tgt_tmp:
            src = Path(src_tmp)
            (src / "news.php").write_text("<?php // stat='0' and typ='3' limit 1 FIND_IN_SET md5($p); ?>", encoding="utf-8")
            (src / "item_edit.php").write_text("<?php // edit ?>", encoding="utf-8")

            sig = discover_micro_signals(src)
            self.assertTrue(sig["auth_signals"]["uses_md5"])
            self.assertTrue(any(c["type"] == "LIMIT_1" for c in sig["sql_contracts"]))
            self.assertTrue(any(c["type"] == "FIND_IN_SET" for c in sig["sql_contracts"]))

            ui_res = apply_ui_template(tgt_tmp, REPO_ROOT, "custom", str(REPO_ROOT / "tests" / "fixtures" / "custom-html-theme"))
            self.assertEqual(ui_res["ui_theme"], "custom")
            layout_text = (Path(tgt_tmp) / "resources" / "views" / "layouts" / "app.blade.php").read_text(encoding="utf-8")
            self.assertIn("vendor/custom-theme/css/custom.css", layout_text)

            rt = inspect_runtime_readiness(tgt_tmp)
            self.assertTrue(rt["passed"])

            (Path(tgt_tmp) / "Ctrl.php").write_text("<?php DB::table('news')->whereRaw('FIND_IN_SET(?, csp)', [$u])->first(); function updateItem(){} ?>", encoding="utf-8")
            parity = audit_target_parity(src, tgt_tmp)
            self.assertTrue(parity["passed"])

    def test_stdio_mcp_roundtrip_via_subprocess(self) -> None:
        msgs = [
            json.dumps({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}}),
            json.dumps({"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}}),
            json.dumps({
                "jsonrpc": "2.0",
                "id": 3,
                "method": "tools/call",
                "params": {"name": "swm_discover", "arguments": {"source_path": str(REPO_ROOT / "tests" / "fixtures" / "legacy-php-crud")}},
            }),
        ]
        res = subprocess.run(
            [sys.executable, "-m", "sandip_web_migrator.cli", "mcp"],
            input="\n".join(msgs) + "\n",
            cwd=str(REPO_ROOT),
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(res.returncode, 0, res.stderr)
        lines = [json.loads(line) for line in res.stdout.strip().splitlines() if line.strip()]
        self.assertEqual(len(lines), 3)
        self.assertEqual(lines[2]["result"]["isError"], False)

    def test_ide_setup_opencode_and_all_preserves_existing_mcps(self) -> None:
        with tempfile.TemporaryDirectory() as home_tmp:
            home = Path(home_tmp)
            oc_dir = home / ".config" / "opencode"
            oc_dir.mkdir(parents=True)
            (oc_dir / "opencode.json").write_text(json.dumps({"mcp": {"ree": {"type": "local", "command": ["ree", "mcp"]}}}), encoding="utf-8")

            actions = setup_ide_integrations("opencode", REPO_ROOT, home_dir=home, cwd=home)
            self.assertTrue(any("opencode.json" in a for a in actions))
            self.assertTrue((oc_dir / "commands" / "swm.md").is_file())
            self.assertTrue((home / ".opencode" / "skills" / "sandip-web-migrator").is_symlink())
            cfg = json.loads((oc_dir / "opencode.json").read_text(encoding="utf-8"))
            self.assertIn("ree", cfg["mcp"])
            self.assertIn("sandip-web-migrator", cfg["mcp"])
            self.assertEqual(cfg["mcp"]["sandip-web-migrator"]["enabled"], True)


if __name__ == "__main__":
    unittest.main()
