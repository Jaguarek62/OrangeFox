#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
import subprocess


POST_WINDOWS81 = {
    "GetSystemCpuSetInformation", "GetDpiForWindow", "GetDpiForSystem",
    "GetSystemMetricsForDpi", "AdjustWindowRectExForDpi",
    "SetProcessDpiAwarenessContext", "SetThreadDpiAwarenessContext",
    "GetThreadDpiAwarenessContext", "GetWindowDpiAwarenessContext",
    "EnableNonClientDpiScaling", "GetThreadDescription", "SetThreadDescription",
    "VirtualAlloc2", "MapViewOfFile3", "UnmapViewOfFile2",
    "VirtualAlloc2FromApp", "MapViewOfFile3FromApp", "IsWow64Process2",
    "GetTempPath2W", "GetTempPath2A", "GetMachineTypeAttributes",
    "AreDpiAwarenessContextsEqual", "IsValidDpiAwarenessContext",
    "GetAwarenessFromDpiAwarenessContext", "GetUserDefaultGeoName",
    "GetSystemDefaultGeoName", "GetThreadSelectedCpuSets", "SetThreadSelectedCpuSets",
    "GetProcessDefaultCpuSets", "SetProcessDefaultCpuSets", "GetProcessDefaultCpuSetMasks",
    "SetProcessDefaultCpuSetMasks", "GetThreadSelectedCpuSetMasks", "SetThreadSelectedCpuSetMasks",
    "QueryUnbiasedInterruptTimePrecise", "QueryInterruptTimePrecise", "QueryInterruptTime",
}


def inspect(path, root, dumpbin):
    completed = subprocess.run(
        [str(dumpbin), "/nologo", "/headers", "/imports", str(path)],
        capture_output=True, check=False,
    )
    text = completed.stdout.decode("utf-8", errors="replace")
    result = {"path": path.relative_to(root).as_posix(), "imports": [], "errors": []}
    if completed.returncode:
        result["errors"].append(completed.stderr.decode("utf-8", errors="replace") or text)
        return result
    for pattern, key in [
        (r"^\s+([0-9A-F]+) machine \(([^)]+)\)", "machine"),
        (r"^\s+(\d+)\.(\d+) operating system version", "osVersion"),
        (r"^\s+(\d+)\.(\d+) subsystem version", "subsystemVersion"),
    ]:
        match = re.search(pattern, text, re.MULTILINE)
        if not match:
            result["errors"].append("Missing " + key)
        else:
            result[key] = match.group(2) if key == "machine" else f"{int(match[1])}.{int(match[2])}"
    mode = None
    current = None
    for line in text.splitlines():
        if "following delay load imports" in line.lower():
            mode, current = "delay", None
        elif "following imports" in line.lower():
            mode, current = "normal", None
        elif line.strip() == "Summary":
            mode, current = None, None
        elif mode:
            module = re.fullmatch(r"\s{4}(\S+\.(?:dll|drv))", line, re.IGNORECASE)
            if module:
                current = {"module": module[1], "kind": mode, "symbols": []}
                result["imports"].append(current)
            elif current:
                symbol = re.fullmatch(r"\s+(?:[0-9A-F]+\s+)?[0-9A-F]+\s+([A-Za-z_?$@]\S*)\s*", line)
                if symbol and symbol[1] not in {"Attributes", "Characteristics", "TimeStamp"}:
                    current["symbols"].append(symbol[1])
    result["importModuleCount"] = len(result["imports"])
    result["namedImportCount"] = sum(len(entry["symbols"]) for entry in result["imports"])
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path)
    parser.add_argument("--dumpbin", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--file", action="append", dest="selected_files")
    args = parser.parse_args()
    root = args.root.resolve(strict=True)
    files = [root / name for name in args.selected_files] if args.selected_files else sorted(path for path in root.rglob("*") if path.is_file() and path.suffix.lower() in {".exe", ".dll"})
    if not files:
        parser.error("No package EXE/DLL files found")
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(lambda path: inspect(path, root, args.dumpbin), files))
    headers = []
    imports = []
    delayed = []
    for result in results:
        for field in ("osVersion", "subsystemVersion"):
            if field in result and tuple(map(int, result[field].split("."))) > (6, 2):
                headers.append({"path": result["path"], "field": field, "version": result[field]})
        for module in result["imports"]:
            for symbol in module["symbols"]:
                if symbol in POST_WINDOWS81:
                    (imports if module["kind"] == "normal" else delayed).append({
                        "path": result["path"], "module": module["module"], "symbol": symbol,
                    })
    report = {
        "root": str(root), "fileCount": len(results), "files": results,
        "headersAbove62": headers, "knownPost81NormalImports": imports,
        "knownPost81DelayedImports": delayed,
        "scope": "Real dumpbin headers/imports, including delayed imports. Header versions in vendor DLLs are review metadata, not proof of a loader block; Microsoft's downlevel UCRT also uses 10.0 headers. The post-8.1 symbol list is limited. API-set availability, ordinals, optional DLL loading and actual behavior require separate target validation.",
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    errors = sum(bool(result["errors"]) for result in results)
    print(f"Files: {len(results)}; inspection errors: {errors}; headers above 6.2: {len(headers)}; known post-8.1 normal imports: {len(imports)}; delayed: {len(delayed)}")
    print("Report: " + str(args.output.resolve()))
    return int(bool(errors or headers or imports))


if __name__ == "__main__":
    raise SystemExit(main())
