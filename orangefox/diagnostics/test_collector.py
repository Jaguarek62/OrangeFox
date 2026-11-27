# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import copy
import datetime as dt
import http.client
import json
import tempfile
import threading
import unittest
from pathlib import Path

from collector import MAX_BYTES, Collector, Store, utc_day

SAMPLE = {
    "schema": 1,
    "installationId": "4a4676b2-0cd3-4a83-87de-70c66bc2e463",
    "buildId": "20261127120637",
    "os": {"version": "6.3", "build": 9600, "arch": "x86-64"},
    "hardware": {
        "cpuVendor": "intel",
        "cpuFamily": 6,
        "cpuModel": 69,
        "threads": 4,
        "memoryGiB": 4,
    },
    "graphics": {
        "adapters": [
            {"vendor": "0x8086", "device": "0x0a16", "driver": "10.18.14.4889"},
            None,
        ],
        "activeAdapter": 0,
        "compositor": "hardware",
        "errors": {"texture": 1, "media": 0, "deviceLost": 0, "composition": 0},
    },
}


class TestCollector(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.store = Store(self.root / "reports", limit=2)
        self.server = Collector(0, self.store)
        self.thread = threading.Thread(target=self.server.serve_forever)
        self.thread.start()
        self.addCleanup(self.stop)

    def stop(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()

    def send(self, report=None, *, payload=None, method="POST", path="/v1/reports"):
        if payload is None and report is not None:
            payload = json.dumps(report)
        connection = http.client.HTTPConnection(
            "127.0.0.1", self.server.server_port, timeout=3
        )
        try:
            connection.request(
                method, path, payload, {"Content-Type": "application/json"}
            )
            response = connection.getresponse()
            response.read()
            return response.status
        finally:
            connection.close()

    def test_folder_and_duplicate(self):
        self.assertEqual(self.send(SAMPLE), 204)
        changed = copy.deepcopy(SAMPLE)
        changed["graphics"]["errors"]["texture"] = 2
        self.assertEqual(self.send(changed), 204)
        saved = list(self.store.root.rglob("*.json"))
        self.assertEqual(len(saved), 1)
        self.assertEqual(saved[0].parent.name, SAMPLE["installationId"])
        self.assertEqual(json.loads(saved[0].read_text()), SAMPLE)
        self.assertEqual(self.send(method="GET"), 501)

    def test_reject_private_data_or_traversal(self):
        for changed in [
            {**SAMPLE, "url": "https://example.org/private"},
            {**SAMPLE, "installationId": "../escape"},
            {
                **SAMPLE,
                "graphics": {**SAMPLE["graphics"], "errors": {"raw": "private"}},
            },
            {**SAMPLE, "os": {**SAMPLE["os"], "build": True}},
        ]:
            self.assertEqual(self.send(changed), 400, changed)
        self.assertEqual(list(self.store.root.iterdir()), [])

    def test_limits_and_route(self):
        self.assertEqual(self.send(payload="x" * (MAX_BYTES + 1)), 413)
        self.assertEqual(self.send(SAMPLE, path="/v1/reports/other"), 404)
        for suffix in (1, 2):
            changed = {
                **SAMPLE,
                "installationId": f"4a4676b2-0cd3-4a83-87de-70c66bc2e46{suffix}",
            }
            self.assertEqual(self.send(changed), 204)
        self.assertEqual(self.send(SAMPLE), 503)

    def test_retention(self):
        today = utc_day()
        old = today - dt.timedelta(days=30)
        self.assertTrue(self.store.save(SAMPLE, old))
        self.store.prune(today)
        self.assertEqual(list(self.store.root.iterdir()), [])


if __name__ == "__main__":
    unittest.main()
