/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
  clearTimeout: "resource://gre/modules/Timer.sys.mjs",
});

const DAY = 24 * 60 * 60;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const ENABLED = "orangefox.diagnostics.enabled";
const ENDPOINT = "orangefox.diagnostics.endpoint";
const TIMER = "orangefox-diagnostics";
const CPU_VENDORS = new Map([
  ["GenuineIntel", "intel"],
  ["AuthenticAMD", "amd"],
]);
const COMPOSITORS = new Map([
  ["webrender", "hardware"],
  ["webrender (software)", "software"],
]);

function readSafely(fn, fallback) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

function endpoint() {
  return readSafely(() => {
    const url = new URL(
      Services.prefs.getDefaultBranch("").getStringPref(ENDPOINT, "")
    );
    if (
      url.protocol === "https:" &&
      url.pathname === "/v1/reports" &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    ) {
      return url.href;
    }
    return null;
  }, null);
}

function getStateDirectory() {
  const install = Services.dirsvc.get("UpdRootD", Ci.nsIFile).leafName;
  if (!/^[0-9a-f]{1,64}$/i.test(install)) {
    throw new Error("Unknown OrangeFox installation location");
  }
  return PathUtils.join(
    Services.dirsvc.get("LocalAppData", Ci.nsIFile).path,
    "OrangeFox",
    "Diagnostics",
    install
  );
}

function typedString(value, pattern) {
  return typeof value === "string" && pattern.test(value) ? value : null;
}

function bucket(value, buckets) {
  return Number.isFinite(value) && value > 0
    ? (buckets.find(bound => value <= bound) ?? buckets.at(-1))
    : null;
}

function smallInteger(value) {
  return Number.isInteger(value) && value >= 0 && value <= 65535 ? value : null;
}

export function summarizeGpuErrors(failures) {
  const counts = { texture: 0, media: 0, deviceLost: 0, composition: 0 };
  const patterns = {
    texture: /CreateTexture2D failure|manual NT texture sharing rejected/i,
    media: /Failed to create a D3D image/i,
    deviceLost: /DXGI_ERROR_DEVICE_(?:REMOVED|HUNG|RESET)|\b0x887a000[567]\b/i,
    composition:
      /(?:DComposition|DirectComposition).*(?:fail|error)|FEATURE_FAILURE_DCOMP/i,
  };
  for (const entry of failures.slice(0, 1000)) {
    if (typeof entry !== "string") {
      continue;
    }
    for (const [category, pattern] of Object.entries(patterns)) {
      if (pattern.test(entry)) {
        counts[category]++;
      }
    }
  }
  return counts;
}

async function snapshot(installationId) {
  const sys = (key, fallback) =>
    readSafely(() => Services.sysinfo.getProperty(key), fallback);
  let cpu = {};
  try {
    cpu = (await Services.sysinfo.processInfo) ?? {};
  } catch {}
  const gfx = readSafely(
    () => Cc["@mozilla.org/gfx/info;1"].getService(Ci.nsIGfxInfo),
    null
  );
  const adapter = suffix => {
    const vendor = typedString(
      readSafely(() => gfx["adapterVendorID" + suffix], null),
      /^0x[a-f0-9]{4}$/i
    );
    const device = typedString(
      readSafely(() => gfx["adapterDeviceID" + suffix], null),
      /^0x[a-f0-9]{4}$/i
    );
    if (!vendor || !device) {
      return null;
    }
    return {
      vendor: vendor.toLowerCase(),
      device: device.toLowerCase(),
      driver: typedString(
        readSafely(() => gfx["adapterDriverVersion" + suffix], null),
        /^\d{1,5}(?:\.\d{1,5}){1,4}$/
      ),
    };
  };
  const features = readSafely(() => gfx.getFeatures(), {});
  const failures = readSafely(() => Array.from(gfx.getFailures({})), []);
  const adapters = [adapter(""), adapter("2")];
  const compositor =
    typeof features?.compositor === "string"
      ? features.compositor.toLowerCase()
      : "";
  let activeAdapter = adapters[0] ? 0 : null;
  if (adapters[1] && readSafely(() => gfx.isGPU2Active, false)) {
    activeAdapter = 1;
  }
  return {
    schema: 1,
    installationId,
    buildId: typedString(Services.appinfo.appBuildID, /^\d{14}$/),
    os: {
      version: typedString(
        sys("kernelVersion", sys("version", null)),
        /^\d{1,2}\.\d{1,2}$/
      ),
      build: smallInteger(Number(sys("kernelBuild", sys("build", NaN)))),
      arch: typedString(sys("arch", null), /^(?:x86|x86-64|aarch64|arm64)$/),
    },
    hardware: {
      cpuVendor: CPU_VENDORS.get(cpu.vendor) ?? "other",
      cpuFamily: smallInteger(cpu.family),
      cpuModel: smallInteger(cpu.model),
      threads: bucket(cpu.count, [2, 4, 8, 16, 32, 64, 128]),
      memoryGiB: bucket(
        sys("memsize", 0) / 2 ** 30,
        [2, 4, 8, 16, 32, 64, 128]
      ),
    },
    graphics: {
      adapters,
      activeAdapter,
      compositor: COMPOSITORS.get(compositor) ?? "other",
      errors: summarizeGpuErrors(failures),
    },
  };
}

export const OrangeFoxDiagnostics = {
  applicable:
    AppConstants.MOZ_APP_NAME === "orangefox" &&
    AppConstants.platform === "win",
  _active: null,
  _directory: getStateDirectory,

  async state() {
    if (!this.applicable) {
      return { applicable: false };
    }
    const directory = this._directory();
    const enabled =
      Services.prefs.getBoolPref(ENABLED, true) &&
      !(await IOUtils.exists(PathUtils.join(directory, "disabled")));
    return { applicable: true, configured: Boolean(endpoint()), enabled };
  },

  async setEnabled(enabled) {
    if (!this.applicable || typeof enabled !== "boolean") {
      throw new Error("Invalid diagnostic setting");
    }
    if (enabled && !Services.prefs.getBoolPref(ENABLED, true)) {
      return this.state();
    }
    const directory = this._directory();
    const file = PathUtils.join(directory, "disabled");
    if (enabled) {
      await IOUtils.remove(file, { ignoreAbsent: true });
    } else {
      this._active?.abort();
      await IOUtils.makeDirectory(directory, { createAncestors: true });
      await IOUtils.writeUTF8(file, "");
      this._active?.abort();
    }
    return this.state();
  },

  async initialize(win) {
    const url = endpoint();
    if (!win || !url || !(await this.state()).enabled) {
      return;
    }
    const directory = this._directory();
    await IOUtils.makeDirectory(directory, { createAncestors: true });
    const path = PathUtils.join(directory, "identity.json");
    let current = (await IOUtils.exists(path))
      ? await IOUtils.readJSON(path)
      : null;
    if (current?.endpoint !== url || !UUID.test(current?.id ?? "")) {
      win.document.l10n.addResourceIds(["browser/orangefox.ftl"]);
      const buttons = [
        {
          "l10n-id": "orangefox-diagnostics-settings",
          callback() {
            win.gBrowser.selectedTab =
              win.gBrowser.addTrustedTab("about:8support");
          },
        },
        {
          "l10n-id": "orangefox-diagnostics-disable",
          callback: () => {
            this.setEnabled(false).catch(console.error);
          },
        },
      ];
      await win.gNotificationBox.appendNotification(
        "orangefox-diagnostics-notice",
        {
          label: { "l10n-id": "orangefox-diagnostics-notice" },
          priority: win.gNotificationBox.PRIORITY_INFO_MEDIUM,
        },
        buttons
      );
      current = {
        id: Services.uuid.generateUUID().toString().slice(1, -1),
        endpoint: url,
        notifiedAt: Date.now(),
      };
      const nonce = Services.uuid.generateUUID().toString().slice(1, -1);
      await IOUtils.writeJSON(path, current, {
        tmpPath: PathUtils.join(directory, `identity-${nonce}.tmp`),
      });
    }
    const timerMgr = Cc["@mozilla.org/updates/timer-manager;1"].getService(
      Ci.nsIUpdateTimerManager
    );
    timerMgr.registerTimer(TIMER, () => this.send().catch(console.error), DAY);
    Services.obs.addObserver(this, "quit-application");
    await this.send();
  },

  observe() {
    this._active?.abort();
  },

  async send() {
    const url = endpoint();
    if (!url || this._active || !(await this.state()).enabled) {
      return;
    }
    const controller = new AbortController();
    if (this._active) {
      return;
    }
    this._active = controller;
    const timer = lazy.setTimeout(() => controller.abort(), 15000);
    try {
      const directory = this._directory();
      const identity = await IOUtils.readJSON(
        PathUtils.join(directory, "identity.json")
      );
      if (
        identity.endpoint !== url ||
        !UUID.test(identity.id) ||
        !Number.isSafeInteger(identity.notifiedAt) ||
        Date.now() - identity.notifiedAt < DAY * 1000
      ) {
        return;
      }
      const date = new Date().toISOString().slice(0, 10);
      const previous = PathUtils.join(directory, "last-attempt");
      if (
        (await IOUtils.exists(previous)) &&
        (await IOUtils.readUTF8(previous)) === date
      ) {
        return;
      }
      const data = await snapshot(identity.id);
      if (!(await this.state()).enabled || endpoint() !== url) {
        return;
      }
      await IOUtils.writeUTF8(previous, date);
      if (!(await this.state()).enabled || endpoint() !== url) {
        return;
      }
      const response = await fetch(url, {
        method: "POST",
        body: JSON.stringify(data),
        headers: { "Content-Type": "application/json" },
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
        cache: "no-store",
        signal: controller.signal,
      });
      await response.body?.cancel();
    } finally {
      lazy.clearTimeout(timer);
      this._active = null;
    }
  },
};
