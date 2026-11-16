# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

import argparse
import hashlib
import json
import subprocess
import sys
import uuid
import zipfile
from pathlib import Path


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["verify", "probe", "export", "all"])
    options = parser.parse_args()
    root = Path(__file__).resolve().parent
    manifest = json.loads((root / "BUILD-INFO.json").read_text(encoding="utf-8-sig"))
    for group, base in (("runtimeChecks", root / "orangefox"), ("diagnosticChecks", root)):
        for entry in manifest[group]:
            path = (base / entry["path"]).resolve()
            if not path.is_relative_to(base.resolve()):
                raise RuntimeError("Invalid manifest path")
            if hashlib.sha256(path.read_bytes()).hexdigest() != entry["sha256"]:
                raise RuntimeError("Verification failed: " + entry["path"])
    print("Verified OrangeFox R8 build", manifest["buildID"], flush=True)
    if options.action == "verify":
        return 0
    results = root / "results"
    results.mkdir(exist_ok=True)
    if options.action in ("probe", "all"):
        output = results / ("D3D11-" + uuid.uuid4().hex + ".json")
        native = subprocess.run([str(root / "OrangeFoxD3D11Probe.exe"), str(output)], check=False)
        print("Native report:", output, flush=True)
        if native.returncode:
            return native.returncode
    if options.action == "all":
        for mode in ("Normal", "NoZeroCopy", "NoNV12", "Copy"):
            measured = subprocess.run([sys.executable, str(root / "Test-Video.py"), "--mode", mode], check=False)
            if measured.returncode:
                return measured.returncode
    if options.action in ("export", "all"):
        paths = [p for p in results.glob("*.json") if p.name.startswith(("D3D11-", "Video-"))]
        if not paths:
            raise RuntimeError("No diagnostic JSON results were found")
        output = root / ("OrangeFox-R8-vysledky-" + uuid.uuid4().hex + ".zip")
        with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            archive.write(root / "BUILD-INFO.json", "BUILD-INFO.json")
            for path in paths:
                archive.write(path, "results/" + path.name)
        print("Results ZIP:", output, flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
