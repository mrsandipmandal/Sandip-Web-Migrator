"""CLI entry point for Sandip Web Migrator (PyPI distribution)."""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

from . import __version__
from .engine import apply_ui_template, audit_target_parity, discover_micro_signals, inspect_runtime_readiness
from .ide_setup import install_skill_assets, setup_ide_integrations
from .mcp_server import serve_stdio

PACKAGE_DIR = Path(__file__).resolve().parent
REPO_ROOT = PACKAGE_DIR.parent


def _resolve_assets_root() -> Path:
    bundled = PACKAGE_DIR / "assets"
    if (bundled / "SKILL.md").is_file():
        return bundled
    return REPO_ROOT


def _find_node_cli() -> Path | None:
    for candidate in (
        REPO_ROOT / "bin" / "cli.js",
        PACKAGE_DIR / "assets" / "bin" / "cli.js",
    ):
        if candidate.is_file() and shutil.which("node"):
            return candidate
    return None


def cmd_init(args: list[str]) -> int:
    assets_root = _resolve_assets_root()
    if "--ide" in args:
        idx = args.index("--ide")
        if idx + 1 >= len(args):
            print("Error: --ide requires one of: opencode, antigravity, cursor, claude, vscode, all.", file=sys.stderr)
            return 1
        ide = args[idx + 1]
        actions = setup_ide_integrations(ide, assets_root)
        for act in actions:
            print(f"[OK] {act}")
        print(f"Restart {ide} to load the sandip-web-migrator MCP & /swm command.")
        return 0

    target = Path.cwd() / ".agents" / "skills" / "sandip-web-migrator"
    if "--target" in args:
        idx = args.index("--target")
        if idx + 1 >= len(args):
            print("Error: --target requires a directory path.", file=sys.stderr)
            return 1
        target = Path(args[idx + 1]).resolve()

    install_skill_assets(assets_root, target)
    print(f"Installed sandip-web-migrator assets to: {target}")
    print("Tip: run `swm init --ide all` (or opencode/cursor/claude/antigravity/vscode) to auto-configure MCP & /swm command.")
    return 0


def cmd_doctor() -> int:
    print("Checking prerequisites:")
    for tool in ("python3", "git", "php", "composer", "node", "npx"):
        path = shutil.which(tool)
        if path:
            res = subprocess.run([tool, "--version"], capture_output=True, text=True, check=False)
            ver = (res.stdout or res.stderr or "installed").strip().splitlines()[0]
            print(f"  [OK] {tool}: {ver}")
        else:
            print(f"  [MISSING] {tool}")
    return 0


def cmd_validate(args: list[str]) -> int:
    state_path = Path(args[0] if args else "migration_state.json").resolve()
    if not state_path.is_file():
        print(f"Error: State file not found: {state_path}", file=sys.stderr)
        return 1
    try:
        state = json.loads(state_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        print(f"Error: Invalid JSON in {state_path}: {exc}", file=sys.stderr)
        return 1

    required = [
        "project_name", "source_stack", "target_stack", "current_phase",
        "legacy_url", "target_url", "last_checkpoint_commit", "modules",
    ]
    missing = [k for k in required if k not in state]
    if missing:
        print(f"Validation failed: missing {', '.join(missing)}", file=sys.stderr)
        return 1
    valid_phases = {"discovery", "baseline_e2e", "migrating", "completed", "completed_with_issues", "blocked"}
    if state.get("current_phase") not in valid_phases:
        print(f"Validation failed: invalid current_phase '{state.get('current_phase')}'", file=sys.stderr)
        return 1
    print(f"Valid migration_state.json ({len(state.get('modules', []))} module(s), phase: {state['current_phase']}).")
    return 0


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    if not args or args[0] in ("--help", "-h"):
        print(f"sandip-web-migrator v{__version__} (PyPI CLI & MCP)")
        print("Commands: mcp, init, migrate, apply-ui, parity-audit, runtime-check, repair, status, diff-test, validate, doctor, --version")
        return 0
    if args[0] in ("--version", "-v"):
        print(__version__)
        return 0
    if args[0] == "mcp":
        return serve_stdio()

    node_cli = _find_node_cli()
    if node_cli is not None and args[0] not in ("init", "doctor", "validate"):
        res = subprocess.run(["node", str(node_cli), *args], check=False)
        return res.returncode

    cmd, rest = args[0], args[1:]
    if cmd == "init":
        return cmd_init(rest)
    if cmd == "doctor":
        return cmd_doctor()
    if cmd == "validate":
        return cmd_validate(rest)
    if cmd == "discover":
        if not rest:
            print("Error: discover requires <source>", file=sys.stderr)
            return 1
        print(json.dumps(discover_micro_signals(rest[0]), indent=2))
        return 0
    if cmd == "parity-audit":
        src = rest[rest.index("--source") + 1] if "--source" in rest else ""
        tgt = rest[rest.index("--dir") + 1] if "--dir" in rest else "."
        if not src:
            print("Error: --source required", file=sys.stderr)
            return 1
        res_audit = audit_target_parity(src, tgt)
        print(json.dumps(res_audit, indent=2))
        return 0 if res_audit["passed"] else 1
    if cmd == "runtime-check":
        tgt = rest[rest.index("--dir") + 1] if "--dir" in rest else "."
        res_rt = inspect_runtime_readiness(tgt)
        print(json.dumps(res_rt, indent=2))
        return 0 if res_rt["passed"] else 1
    if cmd == "apply-ui":
        tgt = rest[rest.index("--dir") + 1] if "--dir" in rest else "."
        theme = rest[rest.index("--ui") + 1] if "--ui" in rest else "bootstrap"
        tpl = rest[rest.index("--template-dir") + 1] if "--template-dir" in rest else None
        print(json.dumps(apply_ui_template(tgt, _resolve_assets_root(), theme, tpl), indent=2))
        return 0

    print(f"Command '{cmd}' requires Node.js runtime or repo CLI (bin/cli.js).", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
