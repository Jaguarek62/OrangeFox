/* Any copyright is dedicated to the Public Domain.
 * https://creativecommons.org/publicdomain/zero/1.0/ */

const { sinon } = ChromeUtils.importESModule(
  "resource://testing-common/Sinon.sys.mjs"
);

add_task(async function test_legacy_default_programs_routes() {
  const sandbox = sinon.createSandbox();
  const nativeDefault = sandbox.stub();
  const picker = sandbox.stub();
  const userChoice = sandbox.stub(ShellService, "setAsDefaultUserChoice");
  const pdfChoice = sandbox.stub(
    ShellService,
    "setAsDefaultPDFHandlerUserChoice"
  );
  sandbox.stub(ShellService, "_isLegacyWindows").returns(true);
  sandbox.stub(ShellService, "_maybeShowSetDefaultGuidanceNotification");
  sandbox.stub(ShellService, "shellService").value({
    setDefaultBrowser: nativeDefault,
    launchSetDefaultAppPicker: picker,
  });
  try {
    await SpecialPowers.pushPrefEnv({
      set: [["browser.shell.setDefaultBrowserUserChoice", true]],
    });
    await ShellService.setDefaultBrowser(false);
    Assert.ok(
      nativeDefault.calledOnceWithExactly(false),
      "Uses native Default Programs"
    );
    Assert.ok(userChoice.notCalled, "Does not write browser UserChoice");
    nativeDefault.resetHistory();
    Assert.ok(
      await ShellService.setAsDefaultPDFHandler(),
      "PDF opens the native chooser"
    );
    Assert.ok(
      nativeDefault.calledOnceWithExactly(false),
      "PDF uses registered application UI"
    );
    Assert.ok(pdfChoice.notCalled, "Does not write PDF UserChoice");
    nativeDefault.resetHistory();
    await ShellService.setAsDefaultProtocolHandler("https");
    Assert.ok(
      nativeDefault.calledOnceWithExactly(false),
      "Protocols use native registered application UI"
    );
    Assert.ok(picker.notCalled, "Does not invoke Windows 10 picker flags");
  } finally {
    sandbox.restore();
  }
});

add_task(async function test_branded_pdf_identity() {
  const sandbox = sinon.createSandbox();
  sandbox.stub(ShellService, "shellService").value({
    queryCurrentDefaultHandlerFor: () =>
      `${Services.appinfo.name}PDF-other-install`,
  });
  try {
    Assert.ok(
      ShellService.getDefaultPDFHandler().knownBrowser,
      "Recognizes its own branded ProgID family"
    );
  } finally {
    sandbox.restore();
  }
});

add_task(async function test_legacy_native_read_only_checks() {
  const native = Cc["@mozilla.org/browser/shell-service;1"].getService(
    Ci.nsIWindowsShellService
  );
  if (!Services.sysinfo.isWindows10BuildOrLater(10240)) {
    Assert.equal(
      native.canSetDefaultBrowserUserChoice(),
      false,
      "Native service refuses the newer UserChoice mechanism"
    );
  }
  const taskbar = Cc["@mozilla.org/windows-taskbar;1"].getService(
    Ci.nsIWinTaskbar
  );
  const pinned = await native.isCurrentAppPinnedToTaskbar(
    taskbar.defaultGroupId
  );
  Assert.equal(
    typeof pinned,
    "boolean",
    "Can inspect pins through compatible shell paths"
  );
});
