#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import argparse
import json
import re
import shutil
import subprocess
from pathlib import Path


def headless_checks(source):
    source = re.sub(
        r"^\s*MessageBox .*$", "\n  SetErrorLevel 2", source, flags=re.MULTILINE
    )
    source = re.sub(r"^\s*ExecShell .*$", "", source, flags=re.MULTILINE)
    return re.sub(
        r'System::Call "kernel32::IsProcessorFeaturePresent\(i 10\)i \.R([78])"',
        r"StrCpy $R\1 $TestSse",
        source,
    )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--stage", type=Path, required=True)
    parser.add_argument("--makensis", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    lab = args.output.resolve()
    if lab.exists():
        parser.error("Use a new output directory")
    shutil.copytree(args.stage, lab)
    installer = (lab / "installer.nsi").read_text(encoding="utf-8")
    entry_start = installer.index(
        '  System::Call "kernel32::IsProcessorFeaturePresent(i 10)i .R7"'
    )
    entry = installer[
        entry_start : installer.index("  ${GetExistingInstallPath}", entry_start)
    ]
    common = (lab / "common.nsh").read_text(encoding="utf-8")
    common_start = common.index("Function InstallOnInitCommon\n")
    common_start = common.index(
        'System::Call "kernel32::IsProcessorFeaturePresent(i 10)i .R8"', common_start
    )
    common = common[
        common_start : common.index("!ifdef HAVE_64BIT_BUILD", common_start)
    ]
    cases = [
        ("Windows7-x64", "0x86010000", 1, 1, 2),
        ("Windows8-x64", "0x86020000", 1, 1, 0),
        ("Windows81-x64", "0x86030000", 1, 1, 0),
        ("Windows10-x64", "0x8A000000", 1, 1, 0),
        ("Windows8-no-SSE2", "0x86020000", 0, 1, 2),
        ("Windows81-no-SSE2", "0x86030000", 0, 1, 2),
        ("Windows10-no-SSE2", "0x8A000000", 0, 1, 2),
        ("Windows8-x86-OS", "0x86020000", 1, 0, 2),
        ("Windows81-x86-OS", "0x86030000", 1, 0, 2),
        ("Windows10-x86-OS", "0x8A000000", 1, 0, 2),
    ]
    results = []
    for layer, checks in [("entry", entry), ("entry-and-common", entry + common)]:
        source = r"""
Unicode true
SilentInstall silent
RequestExecutionLevel user
!include LogicLib.nsh
!include FileFunc.nsh
!include WinVer.nsh
!include x64.nsh
!include branding.nsi
!include defines.nsi
!insertmacro __WinVer_DeclareVars
Var TestSse
Var TestX64
!undef RunningX64
!define RunningX64 '$TestX64 == 1'
LangString WARN_MIN_SUPPORTED_OSVER_CPU_MSG 1033 "unsupported"
LangString WARN_MIN_SUPPORTED_OSVER_MSG 1033 "unsupported"
OutFile "PROBE.exe"
VIAddVersionKey "FileDescription" "OrangeFox installer platform probe"
Function .onInit
  ${GetParameters} $R0
  ${GetOptions} "$R0" "/os=" $__WINVERV
  StrCpy $__WINVERSP 0
  ${GetOptions} "$R0" "/sse=" $TestSse
  ${GetOptions} "$R0" "/x64=" $TestX64
CHECKS
  SetErrorLevel 0
  Quit
FunctionEnd
Section
SectionEnd
""".replace("PROBE", layer).replace("CHECKS", headless_checks(checks))
        (lab / f"{layer}.nsi").write_text(source, encoding="utf-8")
        with (lab / f"{layer}-compile.log").open("w", encoding="utf-8") as log:
            subprocess.run(
                [str(args.makensis.resolve()), "/V2", f"{layer}.nsi"],
                cwd=lab,
                stdout=log,
                stderr=subprocess.STDOUT,
                check=True,
            )
        for name, version, sse, x64, expected in cases:
            result = subprocess.run(
                [
                    str(lab / f"{layer}.exe"),
                    "/S",
                    f"/os={version}",
                    f"/sse={sse}",
                    f"/x64={x64}",
                ],
                cwd=lab,
                timeout=15,
                check=False,
            )
            results.append({
                "layer": layer,
                "case": name,
                "expected": expected,
                "actual": result.returncode,
                "pass": result.returncode == expected,
            })
    (lab / "results.json").write_text(
        json.dumps(results, indent=2) + "\n", encoding="utf-8"
    )
    failed = [result for result in results if not result["pass"]]
    print(
        f"Actual NSIS startup branches with simulated OS/CPU/architecture: {len(results) - len(failed)} PASS, {len(failed)} FAIL"
    )
    for result in failed:
        print(result)
    return int(bool(failed))


if __name__ == "__main__":
    raise SystemExit(main())
