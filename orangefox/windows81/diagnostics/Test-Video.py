# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

import argparse
import ctypes
import hashlib
import json
import os
import socket
import subprocess
import time
import uuid
from ctypes import wintypes
from pathlib import Path


class Marionette:
    def __init__(self, connection):
        self.connection = connection
        self.request_id = 0
        hello = self.receive()
        if hello.get("applicationType") != "gecko" or hello.get("marionetteProtocol") != 3:
            raise RuntimeError("Unexpected protocol")

    def read(self, length):
        chunks = bytearray()
        while len(chunks) < length:
            chunk = self.connection.recv(length - len(chunks))
            if not chunk:
                raise RuntimeError("The controlled browser disconnected")
            chunks.extend(chunk)
        return bytes(chunks)

    def receive(self):
        prefix = bytearray()
        while True:
            value = self.read(1)
            if value == b":":
                break
            if not value.isdigit() or len(prefix) > 8:
                raise RuntimeError("Invalid Marionette frame")
            prefix.extend(value)
        length = int(prefix)
        if not 0 < length <= 4194304:
            raise RuntimeError("Unexpected Marionette frame size")
        return json.loads(self.read(length))

    def command(self, name, parameters):
        self.request_id += 1
        data = json.dumps([0, self.request_id, name, parameters]).encode()
        self.connection.sendall(str(len(data)).encode() + b":" + data)
        response = self.receive()
        if response[:2] != [1, self.request_id]:
            raise RuntimeError("Unexpected response identity")
        if response[2]:
            raise RuntimeError(response[2]["message"])
        return response[3]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=["Normal", "NoZeroCopy", "NoNV12", "Copy"], default="Normal")
    parser.add_argument("--duration", type=int, default=15, choices=range(3, 61))
    parser.add_argument("--browser", type=Path)
    options = parser.parse_args()
    root = Path(__file__).resolve().parent
    manifest = json.loads((root / "BUILD-INFO.json").read_text(encoding="utf-8-sig"))
    browser = (options.browser or root / "orangefox/orangefox.exe").resolve()
    fixture = root / "h264-1080p60.mp4"
    expected = next(f for f in manifest["runtimeChecks"] if f["path"] == "orangefox.exe")
    if hashlib.sha256(browser.read_bytes()).hexdigest() != expected["sha256"]:
        raise RuntimeError("Executable does not match this isolated test package")
    if hashlib.sha256(fixture.read_bytes()).hexdigest() != manifest["controlledVideo"]["sha256"]:
        raise RuntimeError("Controlled H.264 fixture failed integrity verification")
    token = uuid.uuid4().hex
    profile = root / "profiles" / (options.mode + "-" + token)
    profile.mkdir(parents=True)
    (profile / "orangefox-controlled-test.txt").write_text(token)
    results = root / "results"
    results.mkdir(exist_ok=True)
    report = results / ("Video-" + options.mode + "-" + token + ".json")
    with socket.socket() as available:
        available.bind(("127.0.0.1", 0))
        port = available.getsockname()[1]
    prefs = {
        "media.hardware-video-decoding.enabled": True,
        "security.sandbox.gpu.level": 2,
        "browser.shell.checkDefaultBrowser": False,
        "browser.aboutwelcome.enabled": False,
        "browser.startup.page": 0,
        "browser.startup.homepage_override.mstone": "ignore",
        "devtools.debugger.remote-enabled": False,
        "media.wmf.use-nv12-format": options.mode not in ("NoNV12", "Copy"),
        "media.wmf.zero-copy-nv12-textures": options.mode not in ("NoZeroCopy", "Copy"),
        "marionette.port": port,
    }
    (profile / "user.js").write_text("\n".join("user_pref(" + json.dumps(k) + ", " + json.dumps(v) + ");" for k, v in prefs.items()))
    env = os.environ.copy()
    for name in ("MOZ_LOG", "MOZ_LOG_FILE", "RUST_LOG", "MOZ_DISABLE_GPU_SANDBOX", "MOZ_DISABLE_RDD_SANDBOX", "MOZ_PROFILER_STARTUP"):
        env.pop(name, None)
    env["MOZ_REMOTE_ALLOW_SYSTEM_ACCESS"] = "1"
    result = {"schema": 1, "buildID": manifest["buildID"], "mode": options.mode,
              "fixtureSha256": manifest["controlledVideo"]["sha256"],
              "expectedCodec": "H.264 Main, level 4.2, 1920x1080 at 60 fps",
              "durationRequestedSeconds": options.duration, "preferences": prefs,
              "debugger": "Temporary loopback Marionette; two snapshots, no subscriptions or profiler"}
    connection = None
    client = None
    verified = False
    process = None
    actual_process = None
    process_handle = None
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    kernel.OpenProcess.restype = wintypes.HANDLE
    kernel.CloseHandle.argtypes = [wintypes.HANDLE]
    kernel.TerminateProcess.argtypes = [wintypes.HANDLE, wintypes.UINT]
    kernel.QueryFullProcessImageNameW.argtypes = [wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR, ctypes.POINTER(wintypes.DWORD)]
    try:
        print("Controlled H.264:", options.mode, options.duration, "seconds", flush=True)
        process = subprocess.Popen([str(browser), "-no-remote", "--wait-for-browser", "--marionette", "-profile", str(profile), "about:blank"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        deadline = time.monotonic() + 30
        while time.monotonic() < deadline:
            try:
                connection = socket.create_connection(("127.0.0.1", port), timeout=1)
                break
            except OSError:
                time.sleep(0.2)
        if connection is None:
            raise RuntimeError("Test browser did not start; check for an extended-kernel refusal")
        connection.settimeout(options.duration + 20)
        client = Marionette(connection)
        session = client.command("WebDriver:NewSession", {"capabilities": {}})
        actual_process = session["capabilities"]["moz:processID"]
        client.command("Marionette:SetContext", {"value": "chrome"})
        identity = client.command("WebDriver:ExecuteScript", {"script": 'return { profile: Services.dirsvc.get("ProfD", Ci.nsIFile).path, buildID: Services.appinfo.appBuildID };', "args": [], "sandbox": "system"})["value"]
        if Path(identity["profile"]).resolve() != profile or identity["buildID"] != manifest["buildID"]:
            raise RuntimeError("Connected browser does not own this test profile and build")
        verified = True
        process_handle = kernel.OpenProcess(0x1001, False, actual_process)
        if not process_handle:
            raise ctypes.WinError(ctypes.get_last_error())
        image = ctypes.create_unicode_buffer(32768)
        image_length = wintypes.DWORD(len(image))
        if not kernel.QueryFullProcessImageNameW(process_handle, 0, image, ctypes.byref(image_length)) or Path(image.value).resolve() != browser:
            verified = False
            raise RuntimeError("Controlled process identity mismatch")
        client.command("Marionette:SetContext", {"value": "content"})
        client.command("WebDriver:SetTimeouts", {"script": (options.duration + 15) * 1000, "pageLoad": 15000})
        client.command("WebDriver:Navigate", {"url": fixture.as_uri()})
        print("Measuring actual decoder and frames", flush=True)
        result["measurement"] = client.command("WebDriver:ExecuteAsyncScript", {"script": (root / "Capture-Video.js").read_text(), "args": [options.duration, fixture.as_uri()], "sandbox": "system", "newSandbox": True})["value"]
        result["status"] = "measured"
        client.command("Marionette:SetContext", {"value": "chrome"})
        try:
            result["graphicsFailuresAfter"] = client.command(
                "WebDriver:ExecuteScript",
                {
                    "script": 'return Cc["@mozilla.org/gfx/info;1"].getService(Ci.nsIGfxInfo).getFailures({});',
                    "args": [],
                    "sandbox": "system",
                },
            )["value"]
        except Exception as error:
            result["graphicsSnapshotError"] = str(error)
    except Exception as error:
        result["status"] = "test-tool-error"
        result["error"] = str(error)
    finally:
        if verified and client:
            connection.settimeout(3)
            try:
                client.command("Marionette:Quit", {"flags": ["eAttemptQuit"]})
            except Exception:
                pass
        if connection:
            connection.close()
        if process:
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                if verified and process_handle:
                    kernel.TerminateProcess(process_handle, 1)
                process.terminate()
                process.wait(timeout=5)
        if process_handle:
            kernel.CloseHandle(process_handle)
        report.write_text(json.dumps(result, indent=2), encoding="utf-8")
    print("Report:", report, flush=True)
    return 0 if result["status"] == "measured" and not result["measurement"].get("testError") else 1


if __name__ == "__main__":
    raise SystemExit(main())
