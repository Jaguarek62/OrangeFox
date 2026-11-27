/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const { OrangeFoxUpdater } = ChromeUtils.importESModule(
  "resource:///modules/OrangeFoxUpdater.sys.mjs"
);

const box = document.getElementById("orangefoxUpdateBox");
if (OrangeFoxUpdater.canUpdate()) {
  box.hidden = false;
  const statusText = document.getElementById("orangefoxUpdateStatus");
  const check = document.getElementById("orangefoxUpdateCheck");
  const download = document.getElementById("orangefoxUpdateDownload");
  const install = document.getElementById("orangefoxUpdateInstall");
  const lifetime = new AbortController();
  window.addEventListener("unload", () => lifetime.abort(), { once: true });

  let update;
  let installerPath;

  function setStatus(id, args) {
    document.l10n.setAttributes(statusText, id, args);
  }

  function bind(button, pending, failure, timeout, run) {
    button.addEventListener("command", async event => {
      if (!event.isTrusted || button.disabled) {
        return;
      }
      for (const control of [check, download, install]) {
        control.disabled = true;
      }
      setStatus(pending);
      try {
        await run(
          AbortSignal.any([lifetime.signal, AbortSignal.timeout(timeout)])
        );
      } catch (error) {
        if (!lifetime.signal.aborted) {
          console.error(error);
          setStatus(failure);
        }
      } finally {
        check.disabled = false;
        download.disabled = false;
        install.disabled = false;
        download.hidden = !update || Boolean(installerPath);
        install.hidden = !installerPath;
        if (!button.hidden) {
          button.focus();
        } else if (!install.hidden) {
          install.focus();
        }
      }
    });
  }

  bind(
    check,
    "orangefox-update-checking",
    "orangefox-update-check-failed",
    30_000,
    async signal => {
      update = null;
      installerPath = null;
      update = await OrangeFoxUpdater.check(signal);
      if (update) {
        setStatus("orangefox-update-available", { version: update.version });
      } else {
        setStatus("orangefox-update-current");
      }
    }
  );

  bind(
    download,
    "orangefox-update-downloading",
    "orangefox-update-download-failed",
    1_800_000,
    async signal => {
      installerPath = await OrangeFoxUpdater.download(update, signal);
      setStatus("orangefox-update-ready");
    }
  );

  bind(
    install,
    "orangefox-update-opening",
    "orangefox-update-open-failed",
    30_000,
    async signal => {
      await OrangeFoxUpdater.openInstaller(update, installerPath, signal);
      setStatus("orangefox-update-ready");
    }
  );
}
