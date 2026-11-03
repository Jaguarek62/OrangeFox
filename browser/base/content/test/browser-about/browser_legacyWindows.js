/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

add_task(async function test_web_content_and_image() {
  for (const scheme of ["http", "https"]) {
    await BrowserTestUtils.withNewTab(
      {
        gBrowser,
        url: `${scheme}://example.com/browser/browser/base/content/test/browser-about/file_legacyWindows.html`,
      },
      async browser => {
        Assert.ok(browser.isRemoteBrowser, `${scheme} uses a content process`);
        const result = await SpecialPowers.spawn(browser, [], async () => {
          const img = content.document.querySelector("img");
          await img.decode();
          const response = await content.fetch("file_userAgent.sjs");
          const header = await response.json();
          return {
            title: content.document.title,
            scriptRan: content.wrappedJSObject.testScriptRan,
            width: img.naturalWidth,
            height: img.naturalHeight,
            pid: Services.appinfo.processID,
            userAgent: content.navigator.userAgent,
            oscpu: content.navigator.oscpu,
            header: header.userAgent,
          };
        });
        Assert.equal(result.title, "OrangeFox content smoke", "HTML loaded");
        Assert.ok(
          /\bFirefox\/161\.0\b/.test(result.header),
          "Websites receive the Firefox 161 compatibility identity"
        );
        Assert.ok(
          !result.header.includes("0.1 Beta"),
          "Product version does not replace web compatibility version"
        );
        Assert.ok(result.scriptRan, "Page JavaScript executed");
        Assert.equal(
          result.width,
          16,
          "Remote PNG decoded at its correct width"
        );
        Assert.equal(
          result.height,
          16,
          "Remote PNG decoded at its correct height"
        );
        Assert.notEqual(
          result.pid,
          Services.appinfo.processID,
          "Web content runs outside the parent process"
        );
        if (AppConstants.platform === "win") {
          const version = Services.sysinfo.getProperty("kernelVersion");
          const expectedVersion = Services.env.get("ORANGEFOX_EXPECT_KERNEL");
          if (expectedVersion) {
            Assert.equal(
              version,
              expectedVersion,
              "Kernel version matches the test host"
            );
          }
          info(
            JSON.stringify({
              kernelVersion: version,
              header: result.header,
              oscpu: result.oscpu,
            })
          );
          Assert.ok(
            result.header.includes(`Windows NT ${version}`),
            "HTTP User-Agent reports the kernel NT version"
          );
          Assert.equal(
            result.userAgent,
            result.header,
            "Navigator and HTTP User-Agent agree"
          );
          Assert.ok(
            result.oscpu.startsWith(`Windows NT ${version}`),
            "Navigator oscpu reports the same NT version"
          );
        }
      }
    );
  }
});

add_task(async function test_unified_titlebar_on_windows() {
  if (AppConstants.platform !== "win") {
    return;
  }
  await SpecialPowers.pushPrefEnv({ set: [["browser.tabs.inTitlebar", 2]] });
  const version = Services.sysinfo.getProperty("version");
  const win8Compatibility = Services.env
    .get("__COMPAT_LAYER")
    .toUpperCase()
    .includes("WIN8RTM");
  info(`Windows version: ${version}; WIN8RTM: ${win8Compatibility}`);
  Assert.equal(
    Services.appinfo.drawInTitlebar,
    true,
    "Tabs share the titlebar on Windows 8.x and newer"
  );
  await TestUtils.waitForCondition(
    () => CustomTitlebar.enabled,
    "Browser titlebar follows the platform default"
  );
  Assert.equal(
    document.documentElement.hasAttribute("windows8caption"),
    version === "6.2" || version === "6.3",
    "Windows 8.x uses the compatible system caption symbols"
  );
});
