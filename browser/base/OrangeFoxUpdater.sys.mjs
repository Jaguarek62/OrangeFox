/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  Downloads: "resource://gre/modules/Downloads.sys.mjs",
  DownloadIntegration: "resource://gre/modules/DownloadIntegration.sys.mjs",
  FileUtils: "resource://gre/modules/FileUtils.sys.mjs",
});

const REPOSITORY = "Jaguarek62/OrangeFox";
const RELEASES_URL = `https://api.github.com/repos/${REPOSITORY}/releases?per_page=30`;
const RELEASE_TAG = /^win8-11-v(\d{1,4}\.\d{1,4}\.\d{1,4}-beta\.\d{1,6})$/;
const INSTALLER =
  /^OrangeFox-(\d{1,4}\.\d{1,4})-Beta(?:-R\d{1,6})?-win8\.1-11-x64\.exe$/;
const BUILD_ID = /^\d{14}$/;
const ASSET_LABEL = /^OrangeFox BuildID (\d{14})$/;
const SHA256 = /^sha256:([a-f0-9]{64})$/;
const CDN_ORIGINS = new Set([
  "https://release-assets.githubusercontent.com",
  "https://objects.githubusercontent.com",
]);
const MAX_INSTALLER_BYTES = 512 * 1024 * 1024;
const MAX_METADATA_BYTES = 4 * 1024 * 1024;

function ensurePolicy() {
  if (!OrangeFoxUpdater.canUpdate()) {
    throw new Error("OrangeFox updates are unavailable");
  }
}

function request(url, signal, options) {
  return fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    cache: "no-store",
    signal,
    ...options,
  });
}

async function consume(response, limit, onChunk) {
  const reader = response.body.getReader();
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        return bytes;
      }
      bytes += value.byteLength;
      if (bytes > limit) {
        throw new Error("OrangeFox update response exceeds its size limit");
      }
      await onChunk(value);
    }
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
}

function checkedRelease(release, installedBuild) {
  const version = RELEASE_TAG.exec(release?.tag_name)?.[1];
  if (
    !version ||
    release.draft !== false ||
    release.prerelease !== true ||
    !Array.isArray(release.assets)
  ) {
    return null;
  }
  const installers = release.assets.filter(asset =>
    INSTALLER.test(asset?.name)
  );
  if (installers.length !== 1) {
    return null;
  }
  const [asset] = installers;
  const build = ASSET_LABEL.exec(asset.label)?.[1];
  const sha256 = SHA256.exec(asset.digest)?.[1];
  const url = `https://github.com/${REPOSITORY}/releases/download/${release.tag_name}/${asset.name}`;
  if (
    !version.startsWith(INSTALLER.exec(asset.name)[1] + ".") ||
    !build ||
    build <= installedBuild ||
    !sha256 ||
    asset.state !== "uploaded" ||
    asset.browser_download_url !== url ||
    !Number.isSafeInteger(asset.size) ||
    asset.size <= 0 ||
    asset.size > MAX_INSTALLER_BYTES
  ) {
    return null;
  }
  return Object.freeze({
    version,
    build,
    sha256,
    url,
    name: asset.name,
    size: asset.size,
  });
}

async function verifyInstaller(update, path) {
  const { size } = await IOUtils.stat(path);
  if (
    size !== update.size ||
    (await IOUtils.computeHexDigest(path, "sha256")) !== update.sha256
  ) {
    throw new Error("OrangeFox installer checksum or size mismatch");
  }
}

export const OrangeFoxUpdater = {
  canUpdate() {
    const policies = Services.policies.getActivePolicies();
    return (
      AppConstants.MOZ_APP_NAME === "orangefox" &&
      AppConstants.platform === "win" &&
      Services.appinfo.XPCOMABI.startsWith("x86_64-") &&
      Services.vc.compare(Services.sysinfo.getProperty("version"), "6.3") >=
        0 &&
      !Services.sysinfo.getProperty("isPackagedApp") &&
      Services.policies.isAllowed("appUpdate") &&
      !policies?.AppUpdatePin &&
      !policies?.AppUpdateURL
    );
  },

  async check(signal) {
    ensurePolicy();
    const response = await request(RELEASES_URL, signal, {
      redirect: "error",
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!response.ok || response.url !== RELEASES_URL) {
      await response.body?.cancel();
      throw new Error(`OrangeFox release check failed (${response.status})`);
    }

    let json = "";
    const decoder = new TextDecoder();
    await consume(response, MAX_METADATA_BYTES, chunk => {
      json += decoder.decode(chunk, { stream: true });
    });
    return this.selectRelease(
      JSON.parse(json + decoder.decode()),
      Services.appinfo.appBuildID
    );
  },

  selectRelease(releases, installedBuild) {
    if (!Array.isArray(releases) || !BUILD_ID.test(installedBuild)) {
      throw new Error("Invalid OrangeFox release metadata");
    }
    const updates = releases
      .map(release => checkedRelease(release, installedBuild))
      .filter(Boolean)
      .sort((a, b) => b.build.localeCompare(a.build));
    if (updates[0] && updates[0].build === updates[1]?.build) {
      throw new Error(
        "Multiple OrangeFox updates have the same build identifier"
      );
    }
    return updates[0] ?? null;
  },

  async download(update, signal) {
    ensurePolicy();
    const directory = await IOUtils.createUniqueDirectory(
      await lazy.Downloads.getPreferredDownloadsDirectory(),
      "OrangeFox Update"
    );
    const part = PathUtils.join(directory, update.name + ".part");
    const path = PathUtils.join(directory, update.name);
    let completed = false;
    try {
      const response = await request(update.url, signal);
      if (
        response.status !== 200 ||
        (response.url !== update.url &&
          !CDN_ORIGINS.has(new URL(response.url).origin))
      ) {
        await response.body?.cancel();
        throw new Error("Unexpected OrangeFox installer response");
      }
      await IOUtils.write(part, new Uint8Array(), { mode: "create" });
      await consume(response, update.size, chunk =>
        IOUtils.write(part, chunk, { mode: "append" })
      );
      signal.throwIfAborted();
      await verifyInstaller(update, part);
      const platform = Cc[
        "@mozilla.org/toolkit/download-platform;1"
      ].getService(Ci.mozIDownloadPlatform);
      await platform.maybeWriteDownloadOriginInformation(
        new lazy.FileUtils.File(part),
        Services.io.newURI(update.url),
        null,
        false
      );
      signal.throwIfAborted();
      ensurePolicy();
      await IOUtils.move(part, path, { noOverwrite: true });
      completed = true;
      return path;
    } finally {
      if (!completed) {
        try {
          await IOUtils.remove(part, { ignoreAbsent: true });
          await IOUtils.remove(directory, { ignoreAbsent: true });
        } catch (error) {
          console.error(error);
        }
      }
    }
  },

  async openInstaller(update, path, signal) {
    ensurePolicy();
    await verifyInstaller(update, path);
    signal.throwIfAborted();
    ensurePolicy();
    await lazy.DownloadIntegration.launchDownload(
      {
        source: { url: update.url },
        target: { path },
        contentType: "application/octet-stream",
      },
      { useSystemDefault: true }
    );
  },
};
