"""Native Python analysis, micro-detail memory, parity audit, UI theme, and runtime engine."""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

IGNORE_DIRS = {"node_modules", "vendor", ".git", "storage", "bootstrap", "test-results", "playwright-report", ".worktrees"}


def _walk_files(root: Path, exts: set[str] | None = None) -> list[dict[str, str]]:
    results: list[dict[str, str]] = []
    if not root.is_dir():
        return results
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in sorted(dirnames) if d not in IGNORE_DIRS]
        for fname in sorted(filenames):
            fpath = Path(dirpath) / fname
            ext = fpath.suffix.lower()
            if exts is None or ext in exts:
                results.append({
                    "full_path": str(fpath),
                    "rel_path": fpath.relative_to(root).as_posix(),
                    "ext": ext,
                })
    return results


def _safe_read(path_str: str) -> str:
    try:
        return Path(path_str).read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return ""


def discover_micro_signals(source_dir: str | Path) -> dict[str, Any]:
    root = Path(source_dir).resolve()
    if not root.is_dir():
        raise FileNotFoundError(f"Source directory not found: {root}")

    sql_contracts: list[dict[str, Any]] = []
    edit_pages: list[str] = []
    print_views: list[str] = []
    csv_exports: list[str] = []
    credential_files: list[str] = []
    static_assets: list[str] = []
    portals: set[str] = set()
    status_conventions: list[dict[str, str]] = []
    formulas: list[dict[str, str]] = []

    ui_widgets = {
        "marquee": False,
        "image_modal": False,
        "date_filters": False,
        "pagination": False,
        "dynamic_menu": False,
        "conditional_file_upload": False,
        "edit_pages": edit_pages,
        "print_views": print_views,
        "csv_exports": csv_exports,
    }
    auth_signals = {
        "uses_md5": False,
        "uses_mpass": False,
        "uses_captcha": False,
        "uses_bruteforce_lock": False,
        "dual_stat_actnum": False,
        "uses_userlevel": False,
        "uses_google_drive": False,
    }

    for f in _walk_files(root):
        rel = f["rel_path"]
        base = os.path.basename(rel)
        ext = f["ext"]

        if re.search(r"\.(pdf|xlsx|xls|png|jpg|jpeg|gif|svg|ico)$", base, re.I):
            static_assets.append(rel)
            continue
        if re.search(r"(?:credentials|token)\.json$", base, re.I):
            credential_files.append(rel)
            continue
        if ext not in {".php", ".sql", ".js", ".ts", ".html"}:
            continue

        content = _safe_read(f["full_path"])
        if "/" in rel:
            top = rel.split("/", 1)[0]
            if top.lower() not in {"assets", "dist", "plugins", "bower_components", "css", "js", "pic", "docs"}:
                portals.add(top)

        if re.search(r"\blimit\s+1\b|'limit\s+1'", content, re.I):
            sql_contracts.append({"file": rel, "type": "LIMIT_1", "rule": "Preserve single-row LIMIT 1 query via ->first()."})
        if re.search(r"FIND_IN_SET", content, re.I):
            sql_contracts.append({"file": rel, "type": "FIND_IN_SET", "rule": "Preserve FIND_IN_SET filtering and OR/AND parentheses."})
        if re.search(r"ORDER\s+BY\b[^;]*\bASC\b|=>\s*['\"]ASC['\"]", content, re.I):
            sql_contracts.append({"file": rel, "type": "ORDER_ASC", "rule": "Preserve FIFO ascending order where legacy uses ASC."})
        if re.search(r"_\$\{?(?:cy|yr|year|y)\}?|['\"]_['\"]\s*\.\s*\$|date\(['\"]Y['\"]\)", content, re.I):
            sql_contracts.append({"file": rel, "type": "SHARDED_YEAR_TABLE", "rule": "Support year-sharded tables via DynamicTableResolver."})

        if re.search(r"\bmd5\s*\(", content, re.I):
            auth_signals["uses_md5"] = True
        if re.search(r"\bmpass\b", content, re.I):
            auth_signals["uses_mpass"] = True
        if re.search(r"captcha|capcha", content, re.I):
            auth_signals["uses_captcha"] = True
        if re.search(r"numloginfail|lastloginfail", content, re.I):
            auth_signals["uses_bruteforce_lock"] = True
        if re.search(r"\bactnum\b", content, re.I):
            auth_signals["dual_stat_actnum"] = True
        if re.search(r"\buserlevel\b", content, re.I):
            auth_signals["uses_userlevel"] = True
        if re.search(r"drive\.google\.com|Google_Service_Drive|GoogleDriveService", content, re.I):
            auth_signals["uses_google_drive"] = True

        if re.search(r"\bstat['\"]?\s*\]?\s*==\s*['\"]?0\b", content, re.I) and not status_conventions:
            status_conventions.append({
                "file": rel,
                "column": "stat",
                "meaning": "0=Active/Pending, 1=Inactive/Booked, 2=Done, -1=Rejected/Cancelled (verify per table)",
            })

        if re.search(r"<marquee\b", content, re.I):
            ui_widgets["marquee"] = True
        if re.search(r"data-(?:bs-)?toggle=[\"']modal[\"']|#modal", content, re.I):
            ui_widgets["image_modal"] = True
        if re.search(r"(_edit|_edt)\.php$", base, re.I):
            edit_pages.append(rel)
        if re.search(r"(_print|_prnt)\.php$", base, re.I) or re.search(r"window\.print\s*\(", content, re.I):
            print_views.append(rel)
        if re.search(r"(_xl|_export)\.php$", base, re.I) or re.search(r"text/csv|fputcsv", content, re.I):
            csv_exports.append(rel)
        if re.search(r"\b(?:fdate|tdate|fdt|tdt)\b", content, re.I):
            ui_widgets["date_filters"] = True
        if re.search(r"\bpno\b|\bps\b|Showing\s+.*entries", content, re.I):
            ui_widgets["pagination"] = True
        if re.search(r"\bmain_menu\b", content, re.I):
            ui_widgets["dynamic_menu"] = True
        if re.search(r"\bimg_req\b", content, re.I):
            ui_widgets["conditional_file_upload"] = True

        if re.search(r"Numbers_Words|toWords\s*\(", content, re.I) and not any(x["name"] == "indian_currency_words" for x in formulas):
            formulas.append({"file": rel, "name": "indian_currency_words", "rule": "Convert amounts to Indian Rupee words on bills."})
        if re.search(r"CGST|SGST|tdsper", content, re.I) and not any(x["name"] == "tax_gst_tds_math" for x in formulas):
            formulas.append({"file": rel, "name": "tax_gst_tds_math", "rule": "Preserve TDS cutoffs and 18% GST CGST/SGST splits."})

    return {
        "source_path": str(root),
        "project_name": root.name,
        "portals": sorted(portals),
        "auth_signals": auth_signals,
        "status_conventions": status_conventions,
        "sql_contracts": sql_contracts,
        "formulas_and_generators": formulas,
        "static_assets": static_assets[:100],
        "credential_files": credential_files,
        "ui_widgets": ui_widgets,
    }


def audit_target_parity(source_dir: str | Path, target_dir: str | Path) -> dict[str, Any]:
    signals = discover_micro_signals(source_dir)
    tgt_root = Path(target_dir).resolve()
    target_files = _walk_files(tgt_root, {".php", ".js", ".ts", ".tsx", ".jsx"})
    joined = "\n".join(_safe_read(f["full_path"]) for f in target_files)

    checks: list[dict[str, Any]] = []
    sql = signals["sql_contracts"]
    ui = signals["ui_widgets"]

    limit1 = [c for c in sql if c["type"] == "LIMIT_1"]
    if limit1:
        ok = bool(re.search(r"->first\s*\(|->firstOrFail\s*\(|->limit\s*\(\s*1\s*\)|LIMIT\s+1\b", joined, re.I))
        checks.append({
            "id": "sql-limit-1-fidelity",
            "passed": ok,
            "detail": f"Checked {len(limit1)} legacy LIMIT 1 query contract(s).",
        })

    find_in_set = [c for c in sql if c["type"] == "FIND_IN_SET"]
    if find_in_set:
        ok = bool(re.search(r"FIND_IN_SET", joined, re.I))
        checks.append({
            "id": "find-in-set-filtering",
            "passed": ok,
            "detail": "Checked FIND_IN_SET comma-list filtering.",
        })

    if ui["edit_pages"]:
        ok = bool(re.search(r"\bupdate[A-Z]\w*|\bedit[A-Z]\w*|->update\s*\(", joined))
        checks.append({
            "id": "edit-companion-coverage",
            "passed": ok,
            "detail": f"Legacy has {len(ui['edit_pages'])} edit pages.",
        })

    if ui["print_views"]:
        ok = bool(re.search(r"window\.print\s*\(|print[A-Z]\w*|/print\b", joined))
        checks.append({
            "id": "print-companion-coverage",
            "passed": ok,
            "detail": f"Legacy has {len(ui['print_views'])} print templates.",
        })

    if ui["csv_exports"]:
        ok = bool(re.search(r"streamDownload|fputcsv|export[A-Z]\w*|text/csv", joined))
        checks.append({
            "id": "export-companion-coverage",
            "passed": ok,
            "detail": f"Legacy has {len(ui['csv_exports'])} export scripts.",
        })

    if ui["dynamic_menu"]:
        ok = bool(re.search(r"\bmain_menu\b|MenuService", joined))
        checks.append({
            "id": "dynamic-menu-parity",
            "passed": ok,
            "detail": "Checked main_menu dynamic navigation parity.",
        })

    total = len(checks)
    passed_cnt = sum(1 for c in checks if c["passed"])
    score = 100 if total == 0 else round((passed_cnt / total) * 100)
    return {
        "parity_score": score,
        "passed": all(c["passed"] for c in checks),
        "checks": checks,
        "signals": signals,
    }


def inspect_runtime_readiness(target_dir: str | Path) -> dict[str, Any]:
    root = Path(target_dir).resolve()
    checks: list[dict[str, Any]] = []
    warnings: list[str] = []

    res = subprocess.run(["php", "-m"], capture_output=True, text=True, check=False)
    mods = {m.strip().lower() for m in (res.stdout or "").splitlines() if m.strip()} if res.returncode == 0 else set()
    pdo_sqlite = "pdo_sqlite" in mods

    phpunit = root / "phpunit.xml"
    if phpunit.is_file():
        xml = phpunit.read_text(encoding="utf-8", errors="ignore")
        if re.search(r'DB_CONNECTION[^>]+value=["\']sqlite["\']', xml, re.I) and res.returncode == 0 and not pdo_sqlite:
            warnings.append("phpunit.xml uses sqlite but pdo_sqlite extension is not installed.")
            checks.append({"id": "phpunit-pdo-driver", "passed": False, "detail": "Missing pdo_sqlite while phpunit.xml sets sqlite."})
        else:
            checks.append({"id": "phpunit-pdo-driver", "passed": True, "detail": "PHPUnit DB driver compatible."})

    gitignore = root / ".gitignore"
    if gitignore.is_file():
        gi = gitignore.read_text(encoding="utf-8", errors="ignore")
        missing = []
        if ".env" not in gi:
            missing.append(".env")
        if (root / "storage" / "app" / "google-drive").is_dir() and "google-drive" not in gi:
            missing.append("storage/app/google-drive/")
        checks.append({
            "id": "gitignore-secrets",
            "passed": len(missing) == 0,
            "detail": "OK" if not missing else f"Add to .gitignore: {', '.join(missing)}",
        })

    return {"passed": all(c["passed"] for c in checks), "checks": checks, "warnings": warnings}


def apply_ui_template(output_dir: str | Path, assets_root: Path, ui_theme: str = "bootstrap", template_dir: str | None = None) -> dict[str, Any]:
    out = Path(output_dir).resolve()
    out.mkdir(parents=True, exist_ok=True)
    theme = (ui_theme or "bootstrap").lower()
    state_file = out / "migration_state.json"
    state = json.loads(state_file.read_text(encoding="utf-8")) if state_file.is_file() else {"project_name": out.name}
    project_name = state.get("project_name", out.name)

    created: list[str] = []
    layout_dest = out / "resources" / "views" / "layouts" / "app.blade.php"
    layout_dest.parent.mkdir(parents=True, exist_ok=True)

    if theme == "custom" and template_dir:
        src_tpl = Path(template_dir).resolve()
        if not src_tpl.is_dir():
            raise FileNotFoundError(f"Custom template directory not found: {src_tpl}")
        vendor_dest = out / "public" / "vendor" / "custom-theme"
        for sub in ("css", "js", "images", "img", "assets", "dist", "plugins", "fonts"):
            sub_dir = src_tpl / sub
            if sub_dir.is_dir():
                shutil.copytree(sub_dir, vendor_dest / sub, dirs_exist_ok=True)
        picked = next((c for c in ("layout.blade.php", "app.blade.php", "layout.html", "index.html") if (src_tpl / c).is_file()), None)
        if picked:
            html = (src_tpl / picked).read_text(encoding="utf-8")
        else:
            html = (assets_root / "templates" / "ui" / "bootstrap" / "layout.blade.php").read_text(encoding="utf-8")
        html = re.sub(
            r'(href|src)=["\'](?!https?://|/|{{)(css|js|images|img|assets|dist|plugins|fonts)/([^"\']+)["\']',
            r'\1="{{ asset(\'vendor/custom-theme/\2/\3\') }}"',
            html,
            flags=re.I,
        )
        html = re.sub(r"\{\{\s*SIDEBAR\s*\}\}", "@includeIf('partials.dynamic-sidebar')", html, flags=re.I)
        html = re.sub(r"\{\{\s*CONTENT\s*\}\}", "@yield('content')", html, flags=re.I)
        html = html.replace("{{PROJECT_NAME}}", project_name)
        layout_dest.write_text(html, encoding="utf-8")
        created.append("resources/views/layouts/app.blade.php")
    else:
        folder = "tailwind" if theme == "tailwind" else "bootstrap"
        src_layout = assets_root / "templates" / "ui" / folder / "layout.blade.php"
        content = src_layout.read_text(encoding="utf-8").replace("{{PROJECT_NAME}}", project_name)
        layout_dest.write_text(content, encoding="utf-8")
        created.append("resources/views/layouts/app.blade.php")

    if state_file.is_file():
        state["ui_theme"] = theme
        if template_dir:
            state["template_dir"] = str(Path(template_dir).resolve())
        state_file.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")

    return {"ui_theme": theme, "generated_files": created, "updated_at": datetime.now(timezone.utc).isoformat()}
