"""CLI entry point for Sandip Web Migrator (PyPI distribution)."""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

from . import __version__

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
    target = Path.cwd() / ".agents" / "skills" / "sandip-web-migrator"
    if "--target" in args:
        idx = args.index("--target")
        if idx + 1 >= len(args):
            print("Error: --target requires a directory path.", file=sys.stderr)
            return 1
        target = Path(args[idx + 1]).resolve()

    assets_root = _resolve_assets_root()
    target.mkdir(parents=True, exist_ok=True)
    for fname in ("SKILL.md", "mcp-config.json"):
        src = assets_root / fname
        if src.is_file():
            shutil.copy2(src, target / fname)
    for dname in ("schemas", "templates", "references"):
        src_dir = assets_root / dname
        if src_dir.is_dir():
            shutil.copytree(src_dir, target / dname, dirs_exist_ok=True)

    print(f"Installed sandip-web-migrator assets to: {target}")
    print("Next: merge mcp-config.json into your agent MCP config and set MIGRATOR_WORKSPACE & LEGACY_DB_DSN.")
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
        print(f"sandip-web-migrator v{__version__} (PyPI CLI)")
        print("Commands: init, migrate, repair, status, diff-test, parity-audit, validate, doctor, --version")
        return 0
    if args[0] in ("--version", "-v"):
        print(__version__)
        return 0

    node_cli = _find_node_cli()
    if node_cli is not None:
        res = subprocess.run(["node", str(node_cli), *args], check=False)
        return res.returncode

    cmd, rest = args[0], args[1:]
    if cmd == "init":
        return cmd_init(rest)
    if cmd == "doctor":
        return cmd_doctor()
    if cmd == "validate":
        return cmd_validate(rest)

    print(f"Command '{cmd}' requires Node.js runtime or repo CLI (bin/cli.js).", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
