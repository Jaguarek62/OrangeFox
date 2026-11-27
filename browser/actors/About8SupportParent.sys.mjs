/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import {
  decodeGPUResults,
  evaluateAcceleration,
} from "resource:///actors/About8Support.sys.mjs";

import { OrangeFoxDiagnostics } from "resource:///actors/OrangeFoxDiagnostics.sys.mjs";

function readGraphics() {
  const graphics = { errors: {} };
  try {
    const info = Cc["@mozilla.org/gfx/info;1"].getService(Ci.nsIGfxInfo);
    for (const key of [
      "adapterDescription",
      "adapterVendorID",
      "adapterDeviceID",
      "adapterRAM",
      "adapterDriverVersion",
      "adapterDriverDate",
      "adapterDescription2",
      "adapterVendorID2",
      "adapterDeviceID2",
      "adapterRAM2",
      "adapterDriverVersion2",
      "adapterDriverDate2",
      "isGPU2Active",
    ]) {
      try {
        graphics[key] = info[key];
      } catch (error) {
        graphics.errors[key] = String(error);
      }
    }
    for (const [key, method] of [
      ["features", "getFeatures"],
      ["featureLog", "getFeatureLog"],
      ["info", "getInfo"],
      ["crashGuards", "getActiveCrashGuards"],
    ]) {
      try {
        graphics[key] = info[method]();
      } catch (error) {
        graphics.errors[key] = String(error);
      }
    }
    try {
      const indices = {};
      graphics.failures = info.getFailures(indices);
      graphics.directComposition = {
        requested: Services.prefs.getBoolPref(
          "gfx.webrender.dcomp-win.enabled",
          true
        ),
        device2Only: Services.prefs.getBoolPref(
          "gfx.webrender.dcomp-win.force-device2",
          false
        ),
        evidence: graphics.failures.filter(
          entry =>
            entry.includes("OrangeFox DComp:") ||
            entry.includes("OrangeFox presentation:")
        ),
      };
    } catch (error) {
      graphics.errors.failures = String(error);
    }
  } catch (error) {
    graphics.errors.service = String(error);
  }
  return graphics;
}

export class About8SupportParent extends JSWindowActorParent {
  static getDesktopDirectory() {
    return Services.dirsvc.get("Desk", Ci.nsIFile).path;
  }

  async receiveMessage({ name, data }) {
    if (
      this.manager.documentPrincipal?.URI?.spec !== "about:8support" ||
      this.browsingContext !== this.browsingContext.top
    ) {
      throw new Error(
        "GPU diagnostics require the top-level about:8support page"
      );
    }
    if (name === "About8Support:DiagnosticsState") {
      return OrangeFoxDiagnostics.state();
    }
    if (name === "About8Support:SetDiagnosticsEnabled") {
      return OrangeFoxDiagnostics.setEnabled(data);
    }
    if (name === "About8Support:Begin") {
      return this.begin();
    }
    if (name === "About8Support:Finish") {
      if (this.finishing || !this.report || this.report.stage !== "started") {
        throw new Error("No active GPU test");
      }
      this.finishing = true;
      try {
        const webgl = decodeGPUResults(data);
        const graphicsAfter = readGraphics();
        const report = {
          ...this.report,
          stage: "complete",
          finished: new Date().toISOString(),
          graphicsAfter,
          webgl,
          evaluation: evaluateAcceleration(graphicsAfter, webgl),
        };
        await IOUtils.writeJSON(this.path, report, {
          tmpPath: `${this.path}.tmp`,
          flush: true,
        });
        this.report = report;
        return { path: this.path, report };
      } finally {
        this.finishing = false;
      }
    }
    throw new Error("Unknown GPU diagnostics request");
  }

  async begin() {
    if (this.starting || this.report?.stage === "started") {
      throw new Error("GPU test already running");
    }
    this.starting = true;
    try {
      const system = {};
      for (const key of ["name", "version", "build", "arch", "memsize"]) {
        try {
          system[key] = Services.sysinfo.getProperty(key);
        } catch (error) {
          system[key] = { error: String(error) };
        }
      }
      try {
        system.processor = await Services.sysinfo.processInfo;
        system.cpucount = system.processor.count;
      } catch (error) {
        system.processor = { error: String(error) };
      }
      if (Services.sysinfo.hasKey("kernelVersion")) {
        system.compatibilityVersion = system.version;
        system.compatibilityBuild = system.build;
        system.version = Services.sysinfo.getProperty("kernelVersion");
        system.build = Services.sysinfo.getProperty("kernelBuild");
      }
      const report = {
        schemaVersion: 1,
        stage: "started",
        started: new Date().toISOString(),
        application: {
          name: Services.appinfo.name,
          version: Services.appinfo.version,
          buildID: Services.appinfo.appBuildID,
          platformVersion: Services.appinfo.platformVersion,
          safeMode: Services.appinfo.inSafeMode,
          userAgent: Cc["@mozilla.org/network/protocol;1?name=http"].getService(
            Ci.nsIHttpProtocolHandler
          ).userAgent,
        },
        system,
        graphicsBefore: readGraphics(),
      };
      const desktop = About8SupportParent.getDesktopDirectory();
      const id = Services.uuid.generateUUID().toString().replace(/[{}]/g, "");
      const date = report.started.slice(0, 19).replace(/[:T]/g, "-");
      const path = PathUtils.join(
        desktop,
        `OrangeFox-8support-${date}-${id}.json`
      );
      await IOUtils.writeJSON(path, report, { mode: "create", flush: true });
      this.report = report;
      this.path = path;
      return { path, report };
    } finally {
      this.starting = false;
    }
  }
}
