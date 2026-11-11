#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import argparse
import hashlib
import json
import zipfile
from pathlib import Path

VERSION = "1.76.0"
XPI_SHA256 = "6f20ff6749193599548770539103069c20948dfcd3e61c3089a67da7bfc3be39"
SOURCE_SHA256 = "16879641688cdf79b9ee4de6bba3dc87084599811660bda60a4e08d382953f53"
ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--xpi", type=Path, required=True)
    parser.add_argument("--source", type=Path, required=True)
    args = parser.parse_args()
    if hashlib.sha256(args.xpi.read_bytes()).hexdigest() != XPI_SHA256:
        raise ValueError("Unexpected upstream uBlock Origin package")
    if hashlib.sha256(args.source.read_bytes()).hexdigest() != SOURCE_SHA256:
        raise ValueError("Unexpected upstream uBlock Origin source archive")
    destination = ROOT / "browser/extensions/orangeblock/extension"
    destination.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(args.xpi) as archive:
        for entry in archive.infolist():
            path = Path(entry.filename)
            if path.is_absolute() or ".." in path.parts:
                raise ValueError("Unsafe archive path")
            if (
                entry.is_dir()
                or entry.filename.startswith("META-INF/")
                or entry.filename == "mozilla-recommendation.json"
            ):
                continue
            target = destination / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(archive.read(entry))
    (destination / "mozilla-recommendation.json").unlink(missing_ok=True)
    manifest_path = destination / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["version"] = VERSION
    manifest["name"] = "OrangeBlock"
    manifest["short_name"] = "OrangeBlock"
    manifest["browser_action"]["default_title"] = "OrangeBlock"
    manifest["icons"] = {size: "img/orangeblock.svg" for size in manifest["icons"]}
    manifest["browser_action"]["default_icon"] = {
        size: "img/orangeblock.svg" for size in ("16", "32", "64")
    }
    manifest["homepage_url"] = "https://github.com/Jaguarek62/OrangeFox"
    manifest["browser_specific_settings"]["gecko"]["id"] = "orangeblock@orangefox.org"
    manifest["browser_specific_settings"]["gecko"].pop("update_url", None)
    manifest["browser_specific_settings"].pop("gecko_android", None)
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    for locale in (destination / "_locales").iterdir():
        messages_path = locale / "messages.json"
        messages = json.loads(messages_path.read_text(encoding="utf-8"))
        for message in messages.values():
            message["message"] = message["message"].replace("uBlock Origin", "OrangeBlock")
        messages["extName"]["message"] = "OrangeBlock"
        messages_path.write_text(
            json.dumps(messages, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
    for suffix, color in (
        ("", "#d86018"),
        ("-off", "#777777"),
        ("-noop", "#b47d45"),
        ("-loading", "#b47d45"),
    ):
        svg = (
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
            f'<path fill="{color}" d="M16 1 29 6v10c0 7-6 12-13 15C9 28 3 23 3 16V6Z"/>'
            '<path fill="none" stroke="white" stroke-width="3" stroke-linecap="round" '
            'stroke-linejoin="round" d="m9 16 5 5 10-11"/></svg>\n'
        )
        for size in (16, 32, 64):
            (destination / f"img/icon_{size}{suffix}.svg").write_text(svg, encoding="utf-8")
        if not suffix:
            (destination / "img/orangeblock.svg").write_text(svg, encoding="utf-8")
    background_path = destination / "js/vapi-background.js"
    background = background_path.read_text(encoding="utf-8")
    for size in (16, 32, 64):
        for suffix in ("", "-off", "-noop", "${flavor}"):
            stem = f"img/icon_{size}{suffix}"
            background = background.replace(stem + ".png", stem + ".svg")
    background_path.write_text(background, encoding="utf-8")
    for html_path in destination.glob("*.html"):
        html_path.write_text(
            html_path.read_text(encoding="utf-8").replace(
                "<title>uBlock Origin", "<title>OrangeBlock"
            ), encoding="utf-8"
        )
    provenance = {
        "upstream": "https://github.com/gorhill/uBlock",
        "tag": VERSION,
        "upstreamXpiSHA256": XPI_SHA256,
        "sourceArchiveSHA256": hashlib.sha256(args.source.read_bytes()).hexdigest(),
        "license": "GPL-3.0-or-later; additional third-party notices preserved",
        "changes": ["OrangeBlock name", "Independent extension ID", "Orange SVG toolbar icons", "Browser-managed updates"],
    }
    source_directory = ROOT / "orangefox/third_party/orangeblock"
    source_directory.mkdir(parents=True, exist_ok=True)
    (source_directory / "uBlock-Origin-1.76.0-source.zip").write_bytes(
        args.source.read_bytes()
    )
    (source_directory / "UPSTREAM.json").write_text(
        json.dumps(provenance, indent=2) + "\n", encoding="utf-8"
    )
    header = (
        "# This Source Code Form is subject to the terms of the Mozilla Public\n"
        "# License, v. 2.0. If a copy of the MPL was not distributed with this\n"
        "# file, You can obtain one at http://mozilla.org/MPL/2.0/.\n\n"
    )
    entries = [
        "  builtin-addons/orangeblock/" + path.relative_to(destination).as_posix()
        + " (extension/" + path.relative_to(destination).as_posix() + ")\n"
        for path in sorted(destination.rglob("*")) if path.is_file()
    ]
    (destination.parent / "jar.mn").write_text(
        header + "browser.jar:\n" + "".join(entries), encoding="utf-8"
    )
    (destination.parent / "moz.build").write_text(
        header + 'JAR_MANIFESTS += ["jar.mn"]\n\n'
        + 'LICENSES += ["orangeblock"]\n'
        + 'LICENSES["orangeblock"].title = "OrangeBlock / uBlock Origin License"\n'
        + 'LICENSES["orangeblock"].text = "extension/LICENSE.txt"\n'
        + 'LICENSES["orangeblock"].notice = "uBlock Origin by Raymond Hill and contributors, modified and bundled as OrangeBlock. Complete upstream source and packaging changes are included in browser/distribution/orangeblock-source."\n'
        + 'LICENSES["orangeblock"].spdx = "GPL-3.0-or-later"\n'
        + 'LICENSES["orangeblock"].paths = ["browser/extensions/orangeblock"]\n\n'
        + 'FINAL_TARGET_FILES.distribution["orangeblock-source"] += [\n'
        + '    "../../../orangefox/third_party/orangeblock/README.md",\n'
        + '    "../../../orangefox/third_party/orangeblock/uBlock-Origin-1.76.0-source.zip",\n'
        + '    "../../../orangefox/third_party/orangeblock/UPSTREAM.json",\n'
        + '    "../../../orangefox/Update-OrangeBlock.py",\n'
        + ']\n', encoding="utf-8"
    )
    print(json.dumps(provenance))


if __name__ == "__main__":
    main()
