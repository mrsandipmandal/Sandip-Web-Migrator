"""Zero-dependency stdio MCP (Model Context Protocol) server for Sandip Web Migrator."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path
from typing import Any

from . import __version__
from .engine import apply_ui_template, audit_target_parity, discover_micro_signals, inspect_runtime_readiness

SERVER_INFO = {"name": "sandip-web-migrator", "version": __version__}
PROTOCOL_VERSION = "2024-11-05"

TOOLS = [
    {
        "name": "swm_discover",
        "description": "Inspect a legacy codebase (non-destructively) to extract SQL invariants (LIMIT 1, ORDER BY ASC/DESC, FIND_IN_SET, sharded tables), status polarity conventions, auth mechanisms, business math, and UI widgets.",
        "inputSchema": {
            "type": "object",
            "properties": {"source_path": {"type": "string"}},
            "required": ["source_path"],
        },
    },
    {
        "name": "swm_apply_ui_template",
        "description": "Apply or switch selectable UI theme templates (bootstrap, tailwind, custom, legacy-parity) in a migrated project directory.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "output_path": {"type": "string"},
                "ui_theme": {"type": "string", "enum": ["bootstrap", "tailwind", "custom", "legacy-parity"]},
                "template_dir": {"type": "string"},
            },
            "required": ["output_path", "ui_theme"],
        },
    },
    {
        "name": "swm_parity_audit",
        "description": "Audit legacy source vs migrated target for SQL LIMIT 1, FIND_IN_SET, Edit/Print/Export companion routes, and dynamic menu parity.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "source_path": {"type": "string"},
                "target_path": {"type": "string"},
            },
            "required": ["source_path", "target_path"],
        },
    },
    {
        "name": "swm_memory",
        "description": "Read or verify micro-detail contracts in MIGRATION_MEMORY.json inside the migrated output directory.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "target_path": {"type": "string"},
                "verify_id": {"type": "string"},
            },
            "required": ["target_path"],
        },
    },
    {
        "name": "swm_runtime_check",
        "description": "Verify PHP PDO extensions, phpunit.xml compatibility, .gitignore secret protections, and secret permissions.",
        "inputSchema": {
            "type": "object",
            "properties": {"target_path": {"type": "string"}},
            "required": ["target_path"],
        },
    },
    {
        "name": "swm_migrate",
        "description": "Run swm migrate to scaffold a separate migrated output directory with selectable UI theme, MIGRATION_MEMORY.json, and DB checks.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "source_path": {"type": "string"},
                "output_path": {"type": "string"},
                "target_stack": {"type": "string"},
                "ui_theme": {"type": "string"},
                "template_dir": {"type": "string"},
                "db_mode": {"type": "string"},
            },
            "required": ["source_path"],
        },
    },
    {
        "name": "swm_repair",
        "description": "Run verification or bounded 5-retry repair/rollback on a migrated output directory.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "target_path": {"type": "string"},
                "verify": {"type": "boolean"},
                "rollback": {"type": "boolean"},
                "module": {"type": "string"},
            },
            "required": ["target_path"],
        },
    },
    {
        "name": "swm_status",
        "description": "Read migration completeness score, current phase, and pending modules from migration_state.json.",
        "inputSchema": {
            "type": "object",
            "properties": {"target_path": {"type": "string"}},
            "required": ["target_path"],
        },
    },
]


def _assets_root() -> Path:
    pkg_dir = Path(__file__).resolve().parent
    bundled = pkg_dir / "assets"
    return bundled if (bundled / "SKILL.md").is_file() else pkg_dir.parent


def _run_cli_subcommand(args: list[str]) -> str:
    cli_py = Path(__file__).resolve().parent / "cli.py"
    res = subprocess.run([sys.executable, str(cli_py), *args], capture_output=True, text=True, check=False)
    output = (res.stdout or "") + ("\n" + res.stderr if res.stderr else "")
    if res.returncode != 0 and not output.strip():
        raise RuntimeError(f"Command failed with exit code {res.returncode}")
    return output.strip()


def _handle_tool_call(name: str, args: dict[str, Any]) -> Any:
    if name == "swm_discover":
        return discover_micro_signals(args["source_path"])
    if name == "swm_apply_ui_template":
        return apply_ui_template(args["output_path"], _assets_root(), args["ui_theme"], args.get("template_dir"))
    if name == "swm_parity_audit":
        return audit_target_parity(args["source_path"], args["target_path"])
    if name == "swm_runtime_check":
        return inspect_runtime_readiness(args["target_path"])
    if name == "swm_memory":
        mem_path = Path(args["target_path"]).resolve() / "MIGRATION_MEMORY.json"
        if not mem_path.is_file():
            raise FileNotFoundError(f"MIGRATION_MEMORY.json not found in {args['target_path']}")
        mem = json.loads(mem_path.read_text(encoding="utf-8"))
        vid = args.get("verify_id")
        if vid:
            for item in mem.get("checklist", []):
                if item.get("id") == vid:
                    item["verified"] = True
            mem_path.write_text(json.dumps(mem, indent=2) + "\n", encoding="utf-8")
        return mem
    if name == "swm_migrate":
        cli_args = ["migrate", args["source_path"]]
        if args.get("output_path"):
            cli_args += ["--output", args["output_path"]]
        if args.get("target_stack"):
            cli_args += ["--target-stack", args["target_stack"]]
        if args.get("ui_theme"):
            cli_args += ["--ui", args["ui_theme"]]
        if args.get("template_dir"):
            cli_args += ["--template-dir", args["template_dir"]]
        if args.get("db_mode"):
            cli_args += ["--db-mode", args["db_mode"]]
        return _run_cli_subcommand(cli_args)
    if name == "swm_repair":
        cli_args = ["repair", "--dir", args["target_path"]]
        if args.get("verify"):
            cli_args.append("--verify")
        if args.get("rollback"):
            cli_args.append("--rollback")
        if args.get("module"):
            cli_args += ["--module", args["module"]]
        return _run_cli_subcommand(cli_args)
    if name == "swm_status":
        state_path = Path(args["target_path"]).resolve() / "migration_state.json"
        if not state_path.is_file():
            raise FileNotFoundError(f"migration_state.json not found in {args['target_path']}")
        return json.loads(state_path.read_text(encoding="utf-8"))
    raise ValueError(f"Unknown tool: {name}")


def handle_jsonrpc_request(msg: dict[str, Any]) -> dict[str, Any] | None:
    method = msg.get("method")
    msg_id = msg.get("id")

    if method == "notifications/initialized" or msg_id is None:
        return None
    if method == "initialize":
        return {
            "jsonrpc": "2.0",
            "id": msg_id,
            "result": {
                "protocolVersion": PROTOCOL_VERSION,
                "capabilities": {"tools": {}},
                "serverInfo": SERVER_INFO,
            },
        }
    if method == "tools/list":
        return {"jsonrpc": "2.0", "id": msg_id, "result": {"tools": TOOLS}}
    if method == "tools/call":
        params = msg.get("params") or {}
        tool_name = params.get("name", "")
        tool_args = params.get("arguments") or {}
        try:
            payload = _handle_tool_call(tool_name, tool_args)
            text = payload if isinstance(payload, str) else json.dumps(payload, indent=2)
            return {
                "jsonrpc": "2.0",
                "id": msg_id,
                "result": {"content": [{"type": "text", "text": text}], "isError": False},
            }
        except Exception as exc:
            return {
                "jsonrpc": "2.0",
                "id": msg_id,
                "result": {"content": [{"type": "text", "text": f"Error: {exc}"}], "isError": True},
            }

    return {"jsonrpc": "2.0", "id": msg_id, "error": {"code": -32601, "message": f"Method not found: {method}"}}


def serve_stdio() -> int:
    while True:
        line = sys.stdin.readline()
        if not line:
            break
        stripped = line.strip()
        if not stripped:
            continue
        if stripped.lower().startswith("content-length:"):
            length = int(stripped.split(":", 1)[1].strip())
            while True:
                hdr = sys.stdin.readline()
                if not hdr or hdr.strip() == "":
                    break
            raw = sys.stdin.read(length)
            req = json.loads(raw)
            resp = handle_jsonrpc_request(req)
            if resp is not None:
                body = json.dumps(resp).encode("utf-8")
                sys.stdout.write(f"Content-Length: {len(body)}\r\n\r\n")
                sys.stdout.flush()
                sys.stdout.buffer.write(body)
                sys.stdout.buffer.flush()
        else:
            req = json.loads(stripped)
            resp = handle_jsonrpc_request(req)
            if resp is not None:
                sys.stdout.write(json.dumps(resp) + "\n")
                sys.stdout.flush()
    return 0


if __name__ == "__main__":
    raise SystemExit(serve_stdio())
