# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import argparse
import datetime as dt
import http.server
import json
import os
import re
import time
from pathlib import Path

ROUTE = "/v1/reports"
MAX_BYTES = 4096
MAX_INSTALLATIONS = 10_000
RETENTION_DAYS = 30
UUID = re.compile(
    r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}"
)
HEX_ID = re.compile(r"0x[0-9a-f]{4}")


def shape(obj, keys):
    return isinstance(obj, dict) and obj.keys() == set(keys.split())


def text(value, pattern):
    return isinstance(value, str) and re.fullmatch(pattern, value) is not None


def optional_int(value, max_value):
    return value is None or type(value) is int and 0 <= value <= max_value


def adapter(value):
    return value is None or (
        shape(value, "vendor device driver")
        and text(value["vendor"], HEX_ID)
        and text(value["device"], HEX_ID)
        and (
            value["driver"] is None
            or text(value["driver"], r"[0-9]{1,5}(?:\.[0-9]{1,5}){1,4}")
        )
    )


def valid(report):
    if (
        not shape(report, "schema installationId buildId os hardware graphics")
        or type(report["schema"]) is not int
        or report["schema"] != 1
        or not text(report["installationId"], UUID)
        or (report["buildId"] is not None and not text(report["buildId"], r"[0-9]{14}"))
    ):
        return False
    os_data, hardware, graphics = report["os"], report["hardware"], report["graphics"]
    bins = (2, 4, 8, 16, 32, 64, 128, None)
    return (
        shape(os_data, "version build arch")
        and (
            os_data["version"] is None
            or text(os_data["version"], r"[0-9]{1,2}\.[0-9]{1,2}")
        )
        and optional_int(os_data["build"], 65535)
        and os_data["arch"] in ("x86", "x86-64", "arm64", "aarch64", None)
        and shape(hardware, "cpuVendor cpuFamily cpuModel threads memoryGiB")
        and hardware["cpuVendor"] in ("intel", "amd", "other")
        and optional_int(hardware["cpuFamily"], 65535)
        and optional_int(hardware["cpuModel"], 65535)
        and (hardware["threads"] is None or type(hardware["threads"]) is int)
        and hardware["threads"] in bins
        and (hardware["memoryGiB"] is None or type(hardware["memoryGiB"]) is int)
        and hardware["memoryGiB"] in bins
        and shape(graphics, "adapters activeAdapter compositor errors")
        and isinstance(graphics["adapters"], list)
        and len(graphics["adapters"]) == 2
        and all(adapter(a) for a in graphics["adapters"])
        and optional_int(graphics["activeAdapter"], 1)
        and (
            graphics["activeAdapter"] is None
            or graphics["adapters"][graphics["activeAdapter"]] is not None
        )
        and graphics["compositor"] in ("hardware", "software", "other")
        and shape(graphics["errors"], "texture media deviceLost composition")
        and all(type(n) is int and 0 <= n <= 1000 for n in graphics["errors"].values())
    )


def utc_day():
    return dt.datetime.now(dt.timezone.utc).date()


class Store:
    def __init__(self, root, limit=MAX_INSTALLATIONS):
        self.root = root.resolve()
        if any((p / ".git").exists() for p in (self.root, *self.root.parents)):
            raise ValueError("Diagnostics storage must be outside Git checkouts")
        self.root.mkdir(mode=0o700, parents=True, exist_ok=True)
        self.limit = limit

    def valid_directory(self, folder):
        return (
            UUID.fullmatch(folder.name)
            and not folder.is_symlink()
            and folder.is_dir()
            and folder.resolve() == folder
        )

    def save(self, report, day):
        folder = self.root / report["installationId"]
        if not folder.exists():
            if (
                sum(1 for p in self.root.iterdir() if self.valid_directory(p))
                >= self.limit
            ):
                return False
            folder.mkdir(mode=0o700)
        if not self.valid_directory(folder):
            return False
        path = folder / f"{day.isoformat()}.json"
        try:
            fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        except FileExistsError:
            return True
        try:
            with os.fdopen(fd, "w", encoding="ascii") as saved:
                json.dump(report, saved, separators=(",", ":"))
                saved.write("\n")
        except OSError:
            path.unlink(missing_ok=True)
            raise
        return True

    def prune(self, day):
        oldest = day - dt.timedelta(days=RETENTION_DAYS - 1)
        for folder in self.root.iterdir():
            if not self.valid_directory(folder):
                continue
            for path in folder.glob("????-??-??.json"):
                if not path.is_file() or path.is_symlink():
                    continue
                try:
                    received = dt.date.fromisoformat(path.stem)
                except ValueError:
                    continue
                if received < oldest:
                    path.unlink()
            if not any(folder.iterdir()):
                folder.rmdir()


class Collector(http.server.HTTPServer):
    def __init__(self, port, store):
        super().__init__(("127.0.0.1", port), Handler)
        self.store = store
        self._next_prune = 0

    def service_actions(self):
        now = time.monotonic()
        if now >= self._next_prune:
            self._next_prune = now + 3600
            self.store.prune(utc_day())

    def handle_error(self, request, client_address):
        # The default handler prints the source address and exception context.
        pass


class Handler(http.server.BaseHTTPRequestHandler):
    timeout = 5

    def log_message(self, format, *args):
        pass

    def reply(self, status):
        self.send_response(status)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_POST(self):
        if self.path != ROUTE:
            return self.reply(404)
        if self.headers.get("Content-Type") != "application/json":
            return self.reply(415)
        lengths = self.headers.get_all("Content-Length") or []
        if self.headers.get("Transfer-Encoding") or len(lengths) != 1:
            return self.reply(400)
        if not text(lengths[0], r"[0-9]{1,8}"):
            return self.reply(400)
        size = int(lengths[0])
        if not 0 < size <= MAX_BYTES:
            return self.reply(413)
        try:
            body = self.rfile.read(size)
            if len(body) != size:
                return self.reply(400)
            report = json.loads(body.decode("utf-8"))
        except (UnicodeError, ValueError, RecursionError):
            return self.reply(400)
        if not valid(report):
            return self.reply(400)
        try:
            return self.reply(204 if self.server.store.save(report, utc_day()) else 503)
        except OSError:
            return self.reply(503)


def main():
    parser = argparse.ArgumentParser(
        description="Run the private OrangeFox diagnostics collector."
    )
    parser.add_argument("--storage", required=True, type=Path)
    parser.add_argument("--port", default=8787, type=int)
    args = parser.parse_args()
    store = Store(args.storage)
    store.prune(utc_day())
    with Collector(args.port, store) as server:
        server.serve_forever()


if __name__ == "__main__":
    main()
