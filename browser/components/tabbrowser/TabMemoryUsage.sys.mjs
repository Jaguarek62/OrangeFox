/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

export const TabMemoryUsage = {
  _sample: null,
  _sampleTime: 0,
  _pending: null,

  async get(tab) {
    if (!tab?.isConnected || tab.hasAttribute("pending")) {
      return null;
    }
    const elapsed = Date.now() - this._sampleTime;
    if (!this._sample || elapsed < 0 || elapsed > 2000) {
      this._pending ??= ChromeUtils.requestProcInfo()
        .then(info => {
          this._sample = new Map(
            info.children.map(process => [process.pid, process.memory])
          );
          this._sampleTime = Date.now();
        })
        .finally(() => {
          this._pending = null;
        });
      await this._pending;
    }

    const owners = new Map();
    let tabPids = [];
    for (const win of Services.wm.getEnumerator("navigator:browser")) {
      for (const otherTab of win.gBrowser.tabs) {
        if (otherTab.hasAttribute("pending")) {
          continue;
        }
        const pids = new Set(win.gBrowser.getTabPids(otherTab));
        if (otherTab == tab) {
          tabPids = [...pids];
        }
        for (const pid of pids) {
          owners.set(pid, (owners.get(pid) ?? 0) + 1);
        }
      }
    }

    let bytes = 0;
    let available = false;
    let shared = false;
    for (const pid of tabPids) {
      const memory = this._sample.get(pid);
      if (!Number.isFinite(memory) || memory < 0) {
        continue;
      }
      const count = owners.get(pid) ?? 1;
      bytes += memory / count;
      shared ||= count > 1;
      available = true;
    }
    return available ? { bytes, shared } : null;
  },
};
