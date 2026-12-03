# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import argparse
import configparser
import os
import re
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

CHANNEL = "orangefox-win8-11"
NAMESPACE = "http://www.mozilla.org/2005/app-update"
RELEASES = "https://github.com/Jaguarek62/OrangeFox/releases"
ROOT = Path(__file__).resolve().parents[2]


def main():
    parser = argparse.ArgumentParser(
        description="Build a signed OrangeFox update for GitHub."
    )
    parser.add_argument("--package", type=Path, required=True)
    parser.add_argument("--mar", type=Path, required=True)
    parser.add_argument("--signmar", type=Path, required=True)
    parser.add_argument("--signing-db", type=Path, required=True)
    parser.add_argument("--nickname", required=True)
    parser.add_argument("--tag", required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    version = re.fullmatch(r"win8-11-v(\d+\.\d+\.\d+-beta\.\d+)", args.tag)
    if not version:
        parser.error("Expected a win8-11 beta release tag")

    def read_ini(filename):
        ini = configparser.ConfigParser(interpolation=None, comment_prefixes=("#", ";"))
        with (args.package / filename).open(encoding="utf-8-sig") as source:
            ini.read_file(source)
        return ini

    app = read_ini("application.ini")["App"]
    gecko = read_ini("platform.ini")["Build"]
    settings = read_ini("update-settings.ini")["Settings"]
    with ZipFile(args.package / "omni.ja") as omni:
        locale = omni.read("default.locale").decode("ascii").strip()
    if (
        app["Name"] != "OrangeFox"
        or gecko["Milestone"].partition(".")[0] != "162"
        or gecko["BuildID"] != app["BuildID"]
        or not re.fullmatch(r"[0-9]{14}", app["BuildID"])
        or settings["ACCEPTED_MAR_CHANNEL_IDS"] != CHANNEL
        or not (args.package / "updater.exe").is_file()
        or not (args.package / "precomplete").is_file()
        or locale != "en-US"
    ):
        parser.error(
            "Expected a packaged OrangeFox Windows x64 en-US build with its updater"
        )

    feed = ROOT / "orangefox/update" / CHANNEL / "WINNT_x86_64-msvc-x64/en-US.xml"
    current = ET.parse(feed).find(f"{{{NAMESPACE}}}update")
    if current is not None and current.get("buildID", "") >= app["BuildID"]:
        parser.error("BuildID must be newer than the published build")

    output = args.output.resolve()
    output.mkdir()
    name = f"OrangeFox-{version[1]}-win8.1-11-x64.complete.mar"
    target = output / name
    certificate = ROOT / "browser/branding/orangefox/update/orangefox-win8-11-mar.der"
    with TemporaryDirectory(dir=output) as temp:
        unsigned = Path(temp) / "unsigned.mar"
        signed = Path(temp) / name
        subprocess.run(
            [
                "bash",
                (ROOT / "tools/update-packaging/make_full_update.sh").as_posix(),
                unsigned.as_posix(),
                args.package.resolve().as_posix(),
                "orangefox",
            ],
            env=os.environ
            | {
                "MAR": args.mar.resolve().as_posix(),
                "MAR_CHANNEL_ID": CHANNEL,
                "MOZ_PRODUCT_VERSION": app["Version"],
            },
            check=True,
        )
        subprocess.run(
            [
                str(args.signmar.resolve()),
                "-d",
                "sql:" + args.signing_db.resolve().as_posix(),
                "-n",
                args.nickname,
                "-s",
                str(unsigned),
                str(signed),
            ],
            check=True,
        )
        subprocess.run(
            [str(args.signmar.resolve()), "-D", str(certificate), "-v", str(signed)],
            check=True,
        )
        signed.replace(target)

    updates = ET.Element("updates", xmlns=NAMESPACE)
    release = ET.SubElement(
        updates,
        "update",
        {
            "type": "minor",
            "appVersion": app["Version"],
            "displayVersion": version[1],
            "buildID": app["BuildID"],
            "detailsURL": f"{RELEASES}/tag/{args.tag}",
        },
    )
    ET.SubElement(
        release,
        "patch",
        {
            "type": "complete",
            "URL": f"{RELEASES}/download/{args.tag}/{name}",
            "size": str(target.stat().st_size),
        },
    )
    ET.indent(updates)
    ET.ElementTree(updates).write(
        output / "en-US.xml", encoding="utf-8", xml_declaration=True
    )
    print(f"Created {name} and its feed entry for build {app['BuildID']}.")
    print("Publish and verify the signed asset before advancing the public feed.")


if __name__ == "__main__":
    main()
