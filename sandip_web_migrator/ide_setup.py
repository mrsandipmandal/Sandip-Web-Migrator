"""Cross-IDE MCP, Skill, and /swm slash-command auto-installer."""

from __future__ import annotations

import json
import os
import shutil
import sys
from pathlib import Path
from typing import Any

SWM_COMMAND_MD = """---
description: Migrate a legacy web project using Sandip Web Migrator (non-destructive output dir, MIGRATION_MEMORY.json, Bootstrap/Tailwind/Custom UI, parity & security gates)
---

Load the `sandip-web-migrator` skill (`~/.agents/skills/sandip-web-migrator/SKILL.md`) and use the `sandip-web-migrator` MCP tools (`swm_discover`, `swm_migrate`, `swm_memory`, `swm_apply_ui_template`, `swm_parity_audit`, `swm_runtime_check`, `swm_repair`, `swm_status`) or `swm` CLI for the user's request:

Request / arguments: `$ARGUMENTS`

Always follow the 5-phase SOP:
1. Never modify the original legacy source directory; write into `<source>-migrated/` or `--output <path>`.
2. Extract and preserve `MIGRATION_MEMORY.json` micro-contracts (`LIMIT 1` -> `->first()`, `ORDER BY ASC/DESC`, `FIND_IN_SET`, `stat=0` polarity, `md5`/`mpass`/Captcha, sharded tables, Drive/local assets, GST/TDS formulas).
3. Ask or apply the selected UI theme (`--ui bootstrap | tailwind | custom --template-dir <path> | legacy-parity`).
4. Verify with tests, `swm_parity_audit`, `swm_runtime_check`, and the security gate before reporting completion.
"""


def _resolve_swm_command() -> str:
    exe = Path(sys.argv[0]).resolve()
    if exe.name in ("swm", "sandip-web-migrator") and exe.is_file():
        return str(exe)
    found = shutil.which("swm")
    return found if found else sys.executable


def _swm_cmd_list() -> list[str]:
    cmd = _resolve_swm_command()
    if Path(cmd).resolve() == Path(sys.executable).resolve():
        return [cmd, "-m", "sandip_web_migrator.cli", "mcp"]
    return [cmd, "mcp"]


def _merge_json_file(path: Path, updater) -> bool:
    path.parent.mkdir(parents=True, exist_ok=True)
    data: dict[str, Any] = {}
    if path.is_file():
        raw = path.read_text(encoding="utf-8").strip()
        if raw:
            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                return False
    updater(data)
    path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    return True


def install_skill_assets(assets_root: Path, target_dir: Path) -> None:
    target_dir.mkdir(parents=True, exist_ok=True)
    for fname in ("SKILL.md", "mcp-config.json"):
        src = assets_root / fname
        if src.is_file():
            shutil.copy2(src, target_dir / fname)
    for dname in ("schemas", "templates", "references"):
        src_dir = assets_root / dname
        if src_dir.is_dir():
            shutil.copytree(src_dir, target_dir / dname, dirs_exist_ok=True)


def setup_ide_integrations(ide: str, assets_root: Path, home_dir: Path | None = None, cwd: Path | None = None) -> list[str]:
    home = home_dir or Path.home()
    work = cwd or Path.cwd()
    target = ide.lower().strip()
    actions: list[str] = []

    skill_dest = home / ".agents" / "skills" / "sandip-web-migrator"
    install_skill_assets(assets_root, skill_dest)
    actions.append(f"Installed skill assets to {skill_dest}")

    cmd_list = _swm_cmd_list()

    if target in ("opencode", "all"):
        oc_dir = home / ".config" / "opencode"
        if target == "opencode" or oc_dir.is_dir():
            cmd_file = oc_dir / "commands" / "swm.md"
            cmd_file.parent.mkdir(parents=True, exist_ok=True)
            cmd_file.write_text(SWM_COMMAND_MD, encoding="utf-8")
            actions.append(f"Created OpenCode /swm command: {cmd_file}")

            oc_skills = home / ".opencode" / "skills"
            oc_skills.mkdir(parents=True, exist_ok=True)
            link_path = oc_skills / "sandip-web-migrator"
            if link_path.is_symlink() or link_path.exists():
                if link_path.is_symlink() or link_path.is_file():
                    link_path.unlink()
            if not link_path.exists():
                os.symlink(skill_dest, link_path)
                actions.append(f"Linked OpenCode skill: {link_path}")

            def _upd_oc(cfg: dict[str, Any]) -> None:
                mcp = cfg.setdefault("mcp", {})
                mcp["sandip-web-migrator"] = {"type": "local", "command": cmd_list, "enabled": True}

            for fname in ("opencode.json", "opencode.jsonc"):
                fpath = oc_dir / fname
                if fname == "opencode.json" or fpath.is_file():
                    if _merge_json_file(fpath, _upd_oc):
                        actions.append(f"Configured OpenCode MCP in {fpath}")

    if target in ("antigravity", "all"):
        ag_dir = home / ".gemini" / "antigravity"
        if target == "antigravity" or ag_dir.is_dir():
            ag_cfg = ag_dir / "mcp_config.json"
            if _merge_json_file(ag_cfg, lambda d: d.setdefault("mcpServers", {}).update({
                "sandip-web-migrator": {"command": cmd_list[0], "args": cmd_list[1:]},
            })):
                actions.append(f"Configured Antigravity MCP in {ag_cfg}")

    if target in ("cursor", "all"):
        cur_dir = home / ".cursor"
        if target == "cursor" or cur_dir.is_dir():
            cur_cfg = cur_dir / "mcp.json"
            if _merge_json_file(cur_cfg, lambda d: d.setdefault("mcpServers", {}).update({
                "sandip-web-migrator": {"command": cmd_list[0], "args": cmd_list[1:]},
            })):
                actions.append(f"Configured Cursor MCP in {cur_cfg}")

    if target in ("claude", "all"):
        cl_dir = home / ".config" / "Claude"
        if target == "claude" or cl_dir.is_dir():
            cl_cfg = cl_dir / "claude_desktop_config.json"
            if _merge_json_file(cl_cfg, lambda d: d.setdefault("mcpServers", {}).update({
                "sandip-web-migrator": {"command": cmd_list[0], "args": cmd_list[1:]},
            })):
                actions.append(f"Configured Claude MCP in {cl_cfg}")
            cl_cmd = home / ".claude" / "commands" / "swm.md"
            cl_cmd.parent.mkdir(parents=True, exist_ok=True)
            cl_cmd.write_text(SWM_COMMAND_MD, encoding="utf-8")
            actions.append(f"Created Claude /swm command: {cl_cmd}")

    if target == "vscode":
        vs_cfg = work / ".vscode" / "mcp.json"
        if _merge_json_file(vs_cfg, lambda d: d.setdefault("servers", {}).update({
            "sandip-web-migrator": {"type": "stdio", "command": cmd_list[0], "args": cmd_list[1:]},
        })):
            actions.append(f"Configured VS Code MCP in {vs_cfg}")

    return actions
