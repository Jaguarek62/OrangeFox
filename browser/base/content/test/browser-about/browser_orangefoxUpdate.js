/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

add_task(async function test_default_toolbar_and_preview() {
  const defaults = Services.prefs.getDefaultBranch("");
  ok(!defaults.getBoolPref("browser.download.autohideButton"));
  ok(!defaults.getBoolPref("browser.tabs.tooltipsShowPidAndActiveness"));
  ok(defaults.getBoolPref("browser.tabs.hoverPreview.showMemoryUsage"));
  const { CustomizableUI } = ChromeUtils.importESModule(
    "moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs"
  );
  is(CustomizableUI.getPlacementOfWidget("downloads-button").area, "nav-bar");
  await BrowserTestUtils.withNewTab("https://example.com/", async browser => {
    const tab = gBrowser.getTabForBrowser(browser);
    const { TabMemoryUsage } = ChromeUtils.importESModule(
      "moz-src:///browser/components/tabbrowser/TabMemoryUsage.sys.mjs"
    );
    const usage = await TabMemoryUsage.get(tab);
    ok(usage && Number.isFinite(usage.bytes) && usage.bytes > 0);
    const panel = document.getElementById("tab-preview-panel");
    const shown = BrowserTestUtils.waitForPopupEvent(panel, "shown");
    EventUtils.synthesizeMouse(tab, 1, 1, { type: "mouseover" });
    await shown;
    const label = panel.querySelector(".tab-preview-memory");
    await TestUtils.waitForCondition(() => !label.hidden);
    await document.l10n.translateElements([label]);
    ok(
      label.textContent.includes("MiB"),
      "A measured memory estimate is shown"
    );
    is(panel.querySelector(".tab-preview-pid").textContent, "");
    panel.hidePopup();
  });
});

add_task(async function test_legacy_icon_ligatures_with_strict_validation() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["gfx.downloadable_fonts.force_static_variations", true],
      ["gfx.downloadable_fonts.otl_validation", 2],
      ["gfx.downloadable_fonts.validate_variation_tables", true],
    ],
  });
  const url =
    getRootDirectory(gTestPath).replace(
      "chrome://mochitests/content",
      "https://example.com"
    ) + "file_legacySymbols.html";
  await BrowserTestUtils.withNewTab(url, async browser => {
    await SpecialPowers.spawn(browser, [], async () => {
      const fonts = await content.document.fonts.load("24px LegacySymbols");
      is(
        fonts.length,
        1,
        "The validated variable font loads as a static instance"
      );
      for (const icon of content.document.querySelectorAll(".icon")) {
        const range = content.document.createRange();
        range.selectNodeContents(icon);
        const width = range.getBoundingClientRect().width;
        ok(
          width > 20 && width < 28,
          `${icon.textContent} forms one icon: ${width}`
        );
      }
      const data = await (
        await content.fetch("file_legacySymbols.ttf")
      ).arrayBuffer();
      const view = new DataView(data);
      for (let i = 0; i < view.getUint16(4); i++) {
        const table = 12 + i * 16;
        if (view.getUint32(table) == 0x66766172) {
          view.setUint16(view.getUint32(table + 8) + 8, 0xffff);
          break;
        }
      }
      const invalid = new content.FontFace("InvalidVariations", data);
      let rejected = false;
      try {
        await invalid.load();
      } catch {
        rejected = true;
      }
      ok(rejected, "Malformed variation data is still rejected by validation");
    });
  });
  await SpecialPowers.popPrefEnv();
});

add_task(async function test_orangeblock_identity_and_user_control() {
  const { AddonManager } = ChromeUtils.importESModule(
    "resource://gre/modules/AddonManager.sys.mjs"
  );
  const id = "orangeblock@orangefox.org";
  const addon = await AddonManager.getAddonByID(id);
  ok(addon, "OrangeBlock is bundled");
  is(addon.name, "OrangeBlock");
  is(addon.version, "1.76.0");
  ok(!addon.isRecommended, "The fork does not claim Mozilla's recommendation");
  ok(
    addon.isBuiltin && addon.isActive,
    "The built-in extension starts enabled"
  );
  ok(
    !addon.hidden && !addon.isSystem,
    "OrangeBlock is a visible user-controlled add-on"
  );
  ok(addon.permissions & AddonManager.PERM_CAN_DISABLE);
  await addon.disable();
  ok(addon.userDisabled && !addon.isActive, "The user can disable OrangeBlock");
  await addon.enable();
  ok(!addon.userDisabled && addon.isActive);
  const systemAddon = (await AddonManager.getAddonsByTypes(["extension"])).find(
    candidate => candidate.isSystem && candidate.isActive
  );
  ok(systemAddon, "A core system extension remains present");
  await Assert.rejects(systemAddon.disable(), /Cannot disable system add-on/);
  ok(systemAddon.isActive, "Core extension protection remains unchanged");
  const source = PathUtils.join(
    Services.dirsvc.get("GreD", Ci.nsIFile).path,
    "browser",
    "distribution",
    "orangeblock-source",
    "uBlock-Origin-1.76.0-source.zip"
  );
  ok(await IOUtils.exists(source), "Corresponding upstream source is shipped");
});

add_task(async function test_orangeblock_filters_requests() {
  const { HttpServer } = ChromeUtils.importESModule(
    "resource://testing-common/httpd.sys.mjs"
  );
  const { AddonManager } = ChromeUtils.importESModule(
    "resource://gre/modules/AddonManager.sys.mjs"
  );
  const addon = await AddonManager.getAddonByID("orangeblock@orangefox.org");
  const server = new HttpServer();
  let requests = 0;
  server.registerPathHandler("/", (_request, response) => {
    response.setHeader("Content-Type", "text/html");
    response.write(`<!doctype html><title>OrangeBlock network test</title>
      <script>
      function loadAd(hostname, port) {
        return new Promise(resolve => {
          const image = new Image();
          image.onload = () => resolve(true);
          image.onerror = () => resolve(false);
          image.src = location.protocol + '//' + hostname + ':' + port + '/ad.svg?' + Math.random();
          document.body.append(image);
        });
      }
      </script><body>`);
  });
  server.registerPathHandler("/ad.svg", (_request, response) => {
    requests++;
    response.setHeader("Content-Type", "image/svg+xml");
    response.write(
      '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'
    );
  });
  server.start(-1);
  const port = server.identity.primaryPort;
  const host = "pagead2.googlesyndication.com";
  server.identity.add("http", host, port);
  await SpecialPowers.pushPrefEnv({
    set: [
      [
        "network.dns.localDomains",
        `${Services.prefs.getCharPref("network.dns.localDomains", "")},${host}`,
      ],
      ["network.stricttransportsecurity.preloadlist", false],
    ],
  });
  try {
    await addon.disable();
    await BrowserTestUtils.withNewTab(
      `http://127.0.0.1:${port}/`,
      async browser => {
        const load = () =>
          SpecialPowers.spawn(
            browser,
            [host, port],
            async (hostname, serverPort) => {
              return content.wrappedJSObject.loadAd(hostname, serverPort);
            }
          );
        ok(
          await load(),
          "The loopback request succeeds with OrangeBlock disabled"
        );
        Assert.greater(
          requests,
          0,
          "The request reached the local test server"
        );
        await addon.enable();
        const { ExtensionParent } = ChromeUtils.importESModule(
          "resource://gre/modules/ExtensionParent.sys.mjs"
        );
        const extension = ExtensionParent.GlobalManager.getExtension(addon.id);
        await TestUtils.waitForCondition(
          () => extension.backgroundContext,
          "The extension background starts"
        );
        const background = extension.backgroundContext.xulBrowser;
        const state = await SpecialPowers.spawn(background, [], async () => {
          const api = content.wrappedJSObject.vAPI;
          return await new Promise(resolve =>
            api.messaging.listeners
              .get("dashboard")
              .fn(
                Cu.cloneInto({ what: "getLists" }, content),
                Cu.cloneInto({}, content),
                Cu.exportFunction(resolve, content)
              )
          );
        });
        Assert.greater(
          state.netFilterCount,
          1000,
          "Bundled network filters loaded"
        );
        Assert.greater(
          state.cosmeticFilterCount,
          1000,
          "Bundled cosmetic filters loaded"
        );
        let blocked = false;
        let before = 0;
        await TestUtils.waitForCondition(
          async () => {
            before = requests;
            blocked = !(await load());
            return blocked;
          },
          "The filtering engine finishes loading",
          250,
          120
        );
        ok(
          blocked,
          "The bundled filtering engine blocks the advertising hostname"
        );
        is(requests, before, "The blocked request never reaches the server");
      }
    );
  } finally {
    await addon.enable();
    await SpecialPowers.popPrefEnv();
    await new Promise(resolve => server.stop(resolve));
  }
});
