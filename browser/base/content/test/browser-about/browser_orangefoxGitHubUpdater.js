/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const { OrangeFoxUpdater } = ChromeUtils.importESModule(
  "resource:///modules/OrangeFoxUpdater.sys.mjs"
);

const { Downloads: UpdateDownloads } = ChromeUtils.importESModule(
  "resource://gre/modules/Downloads.sys.mjs"
);
const { DownloadIntegration: InstallerIntegration } =
  ChromeUtils.importESModule(
    "resource://gre/modules/DownloadIntegration.sys.mjs"
  );

const releasesURL =
  "https://api.github.com/repos/Jaguarek62/OrangeFox/releases?per_page=30";
const tag = "win8-11-v0.1.0-beta.9";
const name = "OrangeFox-0.1-Beta-R9-win8.1-11-x64.exe";
const url = `https://github.com/Jaguarek62/OrangeFox/releases/download/${tag}/${name}`;
const sha256 =
  "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
const readyBuild = "20990101000000";

function makeRelease(overrides = {}, assetOverrides = {}) {
  return {
    tag_name: tag,
    draft: false,
    prerelease: true,
    assets: [
      {
        label: `OrangeFox BuildID ${readyBuild}`,
        state: "uploaded",
        name,
        browser_download_url: url,
        size: 3,
        digest: `sha256:${sha256}`,
        ...assetOverrides,
      },
    ],
    ...overrides,
  };
}

add_task(function test_update_channel_and_version() {
  const select = releases =>
    OrangeFoxUpdater.selectRelease(releases, "20261116115941");
  const release = makeRelease();
  is(select([release]).build, readyBuild, "Accepts a newer matching installer");
  const older = makeRelease({}, { label: "OrangeFox BuildID 20261116115942" });
  is(select([older, release]).build, readyBuild, "Chooses the newest build");
  for (const invalid of [
    makeRelease({ draft: true }),
    makeRelease({ tag_name: "vista-7-v0.1.0-beta.9" }),
    makeRelease({ assets: [release.assets[0], release.assets[0]] }),
    makeRelease({}, { label: "" }),
    makeRelease({}, { label: "OrangeFox BuildID 20261116115941" }),
    makeRelease({}, { label: "OrangeFox BuildID 20261111115137" }),
    makeRelease({}, { digest: "" }),
    makeRelease({}, { browser_download_url: "https://example.org/a.exe" }),
    makeRelease({}, { name: "OrangeFox-0.1-Beta-win8.1-11-arm64.exe" }),
    makeRelease({}, { name: "OrangeFox-0.1-Beta-win8.1-11-x64.zip" }),
  ]) {
    is(select([invalid]), null, "Filters an incompatible or invalid release");
  }
});

add_task(async function test_interactive_verified_download() {
  const directory = await IOUtils.createUniqueDirectory(
    PathUtils.tempDir,
    "orangefox-update-test"
  );
  const sandbox = sinon.createSandbox();
  let dialog;
  try {
    sandbox
      .stub(UpdateDownloads, "getPreferredDownloadsDirectory")
      .resolves(directory);
    const launch = sandbox
      .stub(InstallerIntegration, "launchDownload")
      .resolves();
    const moduleGlobal = Cu.getGlobalForObject(OrangeFoxUpdater);
    const originalFetch = moduleGlobal.fetch;
    let body = "bad";
    let origin = "https://release-assets.githubusercontent.com";
    const requests = [];
    sandbox.stub(moduleGlobal, "fetch").callsFake((input, options) => {
      if (input !== releasesURL && input !== url) {
        return originalFetch(input, options);
      }
      requests.push(input);
      is(options.credentials, "omit", "Does not send cookies or credentials");
      const response = new Response(
        input === releasesURL ? JSON.stringify([makeRelease()]) : body
      );
      Object.defineProperty(response, "url", {
        value: input === releasesURL ? input : origin + "/installer",
      });
      return Promise.resolve(response);
    });

    dialog = window.openDialog(
      "chrome://browser/content/aboutDialog.xhtml",
      "",
      "chrome,dialog,centerscreen"
    );
    await BrowserTestUtils.waitForEvent(dialog, "load");
    const doc = dialog.document;
    const check = doc.getElementById("orangefoxUpdateCheck");
    const download = doc.getElementById("orangefoxUpdateDownload");
    const install = doc.getElementById("orangefoxUpdateInstall");
    const status = doc.getElementById("orangefoxUpdateStatus");
    await TestUtils.waitForCondition(
      () => !doc.getElementById("orangefoxUpdateBox").hidden
    );
    function command(button) {
      EventUtils.synthesizeMouseAtCenter(button, {}, dialog);
    }
    function waitStatus(id) {
      return TestUtils.waitForCondition(() => status.dataset.l10nId === id);
    }

    is(requests.length, 0, "Opening About does not start a network request");
    command(check);
    await waitStatus("orangefox-update-available");
    ok(install.hidden, "Opening an unverified installer is unavailable");

    origin = "https://example.org";
    command(download);
    await waitStatus("orangefox-update-download-failed");
    is(
      (await IOUtils.getChildren(directory)).length,
      0,
      "Rejects wrong download origin"
    );

    origin = "https://release-assets.githubusercontent.com";
    command(download);
    await waitStatus("orangefox-update-download-failed");
    is(
      (await IOUtils.getChildren(directory)).length,
      0,
      "Removes failed download"
    );
    ok(install.hidden, "A wrong checksum does not enable the installer");

    body = "abc";
    command(download);
    await waitStatus("orangefox-update-ready");
    ok(!install.hidden, "The verified installer can now be opened");
    ok(launch.notCalled, "Downloading never opens the installer");
    const [folder] = await IOUtils.getChildren(directory);
    const path = PathUtils.join(folder, name);
    is(await IOUtils.readUTF8(path), body, "Exposes only the completed file");

    command(install);
    await TestUtils.waitForCondition(() => launch.calledOnce);
    await waitStatus("orangefox-update-ready");
    is(launch.firstCall.args[0].target.path, path, "Opens the verified file");

    await IOUtils.writeUTF8(path, "bad");
    command(install);
    await waitStatus("orangefox-update-open-failed");
    ok(launch.calledOnce, "Refuses an installer modified after download");
  } finally {
    dialog?.close();
    sandbox.restore();
    await IOUtils.remove(directory, { recursive: true });
  }
});
