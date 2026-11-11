/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

add_setup(async function () {
  await SearchTestUtils.installSearchExtension(
    {
      name: "OrangeFox Test Search",
      search_url: "https://example.com/",
      search_url_get_params: "q={searchTerms}",
    },
    { setAsDefault: true }
  );
});

add_task(async function test_codec_explanation_has_no_store_link() {
  const { Troubleshoot } = ChromeUtils.importESModule(
    "resource://gre/modules/Troubleshoot.sys.mjs"
  );
  const { WindowsCodecSupport } = ChromeUtils.importESModule(
    "resource://gre/modules/WindowsCodecSupport.sys.mjs"
  );
  const snapshot = await Troubleshoot.snapshot();
  const getStoreURL = WindowsCodecSupport.getStoreURL;
  const sandbox = sinon.createSandbox();
  sandbox
    .stub(WindowsCodecSupport, "getStoreURL")
    .callsFake(codec =>
      getStoreURL.call(WindowsCodecSupport, codec, "win", "6.3")
    );
  try {
    await BrowserTestUtils.withNewTab("about:support", async browser => {
      await SpecialPowers.spawn(browser, [snapshot.media], async media => {
        const win = content.wrappedJSObject;
        await win.snapshotFormatters.media({
          ...media,
          codecSupportInfo: "HEVC LACK_OF_EXTENSION\nAV1 LACK_OF_EXTENSION",
        });
        const tables = content.document.querySelectorAll("#codec-table");
        const table = tables[tables.length - 1];
        ok(table, "Codec support table is rendered");
        is(
          table.querySelectorAll('a[href^="ms-windows-store:"]').length,
          0,
          "No Store handoff exists on Windows 8.1"
        );
        const rows = [...table.querySelectorAll("tr")].filter(row =>
          ["HEVC", "AV1"].includes(row.cells[0]?.textContent)
        );
        is(rows.length, 2);
        for (const row of rows) {
          is(row.cells.length, 5, "All capability columns are retained");
          ok(
            row.cells[2].textContent.includes("Windows 8/8.1"),
            "Unsupported acquisition is explained"
          );
        }
      });
    });
  } finally {
    sandbox.restore();
  }
});

add_task(async function test_newtab_theme_previews() {
  const folder = Services.env
    .get("ORANGEFOX_UI_SNAPSHOTS")
    .replaceAll("/", "\\");
  if (!folder) {
    return;
  }
  const { AddonManager } = ChromeUtils.importESModule(
    "resource://gre/modules/AddonManager.sys.mjs"
  );
  const active = (await AddonManager.getAddonsByTypes(["theme"])).find(
    addon => addon.isActive
  );
  const bookmarks = [];
  for (const [title, url] of [
    ["Wikipedia", "https://www.wikipedia.org/"],
    ["GitHub", "https://github.com/"],
    ["MDN", "https://developer.mozilla.org/"],
  ]) {
    bookmarks.push(
      await PlacesUtils.bookmarks.insert({
        parentGuid: PlacesUtils.bookmarks.toolbarGuid,
        title,
        url,
      })
    );
  }
  await SpecialPowers.pushPrefEnv({
    set: [
      ["intl.locale.requested", "cs"],
      ["orangefox.newtab.background", "orangium"],
    ],
  });
  try {
    await IOUtils.makeDirectory(folder, { ignoreExisting: true });
    for (const [mode, id] of [
      ["dark", "orangium@orangefox.org"],
      ["light", "firefox-compact-light@mozilla.org"],
    ]) {
      await (await AddonManager.getAddonByID(id)).enable();
      await withOrangeFoxPage("about:newtab", async browser => {
        await SpecialPowers.spawn(browser, [mode], async expected => {
          await ContentTaskUtils.waitForCondition(
            () =>
              content.matchMedia("(prefers-color-scheme: dark)").matches ===
              (expected === "dark")
          );
          is(
            content.document.documentElement.scrollWidth,
            content.innerWidth,
            "New Tab fits the viewport"
          );
        });
        const bitmap =
          await window.browsingContext.currentWindowGlobal.drawSnapshot(
            new DOMRect(0, 0, innerWidth, innerHeight),
            1,
            "white"
          );
        const canvas = document.createElementNS(
          "http://www.w3.org/1999/xhtml",
          "canvas"
        );
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        canvas.getContext("2d").drawImage(bitmap, 0, 0);
        const blob = await new Promise(resolve => canvas.toBlob(resolve));
        await IOUtils.write(
          PathUtils.join(folder, `orangefox-beta-newtab-${mode}.png`),
          new Uint8Array(await blob.arrayBuffer())
        );
        bitmap.close();
      });
    }
  } finally {
    await SpecialPowers.popPrefEnv();
    await active?.enable();
    for (const bookmark of bookmarks) {
      await PlacesUtils.bookmarks.remove(bookmark.guid);
    }
  }
});

async function withOrangeFoxPage(url, task) {
  await BrowserTestUtils.withNewTab(
    { gBrowser, url, waitForLoad: false },
    async browser => {
      await TestUtils.waitForCondition(
        () =>
          browser.currentURI.spec === url &&
          browser.browsingContext.currentWindowGlobal?.documentURI.spec === url
      );
      await SpecialPowers.spawn(browser, [], async () => {
        ok(
          !content.document.nodePrincipal.isSystemPrincipal,
          "New Tab has no system principal"
        );
        await ContentTaskUtils.waitForCondition(
          () =>
            content.document
              .getElementById("search")
              ?.placeholder.includes("OrangeFox Test Search"),
          "New Tab state loaded"
        );
        await content.document.l10n.ready;
      });
      await task(browser);
    }
  );
}

add_task(async function test_product_version_and_default_theme() {
  const defaults = Services.prefs.getDefaultBranch("");
  is(
    defaults.getStringPref("extensions.activeThemeID"),
    "orangium@orangefox.org"
  );
  is(defaults.getStringPref("intl.locale.requested"), "");
  is(
    Services.appinfo.version,
    "162.0a1",
    "Engine compatibility version matches the updated source"
  );
  const { AddonManager } = ChromeUtils.importESModule(
    "resource://gre/modules/AddonManager.sys.mjs"
  );
  const theme = await AddonManager.getAddonByID("orangium@orangefox.org");
  ok(theme, "Orangium is installed as a built-in theme");
  is(theme.name, "Orangium");
  const active = (await AddonManager.getAddonsByTypes(["theme"])).find(
    addon => addon.isActive
  );
  await theme.enable();
  try {
    await TestUtils.waitForCondition(
      () => Services.prefs.getIntPref("browser.theme.content-theme") === 0
    );
    const dialog = window.openDialog(
      "chrome://browser/content/aboutDialog.xhtml",
      "",
      "chrome,dialog,centerscreen"
    );
    try {
      await BrowserTestUtils.waitForEvent(dialog, "load");
      await dialog.document.l10n.ready;
      is(
        dialog.document
          .getElementById("version")
          .textContent.replace(/[\u2068\u2069]/g, "")
          .trim(),
        "OrangeFox 0.1 Beta"
      );
      ok(
        dialog.document
          .getElementById("orangefoxEngine")
          .textContent.includes("162.0a1")
      );
    } finally {
      dialog.close();
    }
  } finally {
    await active?.enable();
  }
});

add_task(async function test_minimal_home_and_newtab() {
  const { AboutNewTab } = ChromeUtils.importESModule(
    "resource:///modules/AboutNewTab.sys.mjs"
  );
  is(
    AboutNewTab.activityStream,
    null,
    "No Activity Stream feed is initialized"
  );
  const bookmark = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    index: 0,
    title: "My OrangeFox shortcut",
    url: "https://example.org/orangefox-beta-shortcut",
  });
  const unsafe = await PlacesUtils.bookmarks.insert({
    parentGuid: PlacesUtils.bookmarks.toolbarGuid,
    index: 0,
    title: "Not a website shortcut",
    url: "javascript:alert(1)",
  });
  try {
    for (const url of ["about:home", "about:newtab"]) {
      await withOrangeFoxPage(url, async browser => {
        await SpecialPowers.spawn(browser, [], async () => {
          const doc = content.document;
          ok(
            !!doc.querySelector(
              'script[src="chrome://browser/content/orangefoxNewTab.mjs"]'
            ),
            "Branded document loaded"
          );
          is(
            doc.querySelector("footer small").textContent,
            "OrangeFox Experimental release may contain bugs!"
          );
          ok(
            doc.querySelector(
              'a[href="https://example.org/orangefox-beta-shortcut"]'
            ),
            "User bookmark appears"
          );
          is(
            doc.querySelectorAll('a[href^="javascript:"]').length,
            0,
            "Bookmarklets are excluded"
          );
          is(
            doc.querySelectorAll(
              "iframe, aside, article, .ds-card, .weather, .ai-widget"
            ).length,
            0
          );
          is(doc.querySelectorAll('script[src*="activity-stream"]').length, 0);
          doc.getElementById("background-settings").click();
          ok(
            doc.getElementById("background-dialog").open,
            "Background settings opens"
          );
          doc.getElementById("background-dialog").close();
        });
        const actor =
          browser.browsingContext.currentWindowGlobal.getActor("AboutNewTab");
        await Assert.rejects(
          actor.receiveMessage({
            name: "OrangeFoxNewTab:AddShortcut",
            data: { title: "Bad", url: "javascript:alert(1)" },
          }),
          /HTTP or HTTPS/
        );
        await Assert.rejects(
          actor.receiveMessage({
            name: "OrangeFoxNewTab:SetBackground",
            data: "unknown",
          }),
          /Unknown background/
        );
        await Assert.rejects(
          actor.receiveMessage({ name: "OrangeFoxNewTab:Unknown" }),
          /Unknown OrangeFox/
        );
      });
    }
  } finally {
    await PlacesUtils.bookmarks.remove(bookmark.guid);
    await PlacesUtils.bookmarks.remove(unsafe.guid);
  }
});

add_task(async function test_shortcut_background_and_search() {
  const backgroundPref = "orangefox.newtab.background";
  await SpecialPowers.pushPrefEnv({ set: [[backgroundPref, "orangium"]] });
  let addedBookmark;
  try {
    await withOrangeFoxPage("about:newtab", async browser => {
      await SpecialPowers.spawn(browser, [], async () => {
        const doc = content.document;
        doc.getElementById("add-shortcut").click();
        ok(doc.getElementById("shortcut-dialog").open);
        doc.getElementById("shortcut-name").value = "Saved from New Tab";
        doc.getElementById("shortcut-url").value =
          "https://example.org/orangefox-beta-added";
        doc.getElementById("shortcut-form").requestSubmit();
        await ContentTaskUtils.waitForCondition(
          () => !doc.getElementById("shortcut-dialog").open
        );
        ok(
          doc.querySelector(
            'a[href="https://example.org/orangefox-beta-added"]'
          )
        );
        doc.getElementById("background-settings").click();
        const copper = doc.querySelector('input[value="copper"]');
        copper.click();
        await ContentTaskUtils.waitForCondition(
          () => doc.body.dataset.background === "copper"
        );
        doc.getElementById("background-dialog").close();
      });
      addedBookmark = await PlacesUtils.bookmarks.fetch({
        url: "https://example.org/orangefox-beta-added",
      });
      ok(addedBookmark, "The shortcut is a real user bookmark");
      is(Services.prefs.getStringPref(backgroundPref), "copper");
      const loaded = BrowserTestUtils.browserLoaded(
        browser,
        false,
        spec =>
          new URL(spec).hostname === "example.com" &&
          new URL(spec).searchParams.get("q") === "OrangeFox beta"
      );
      await SpecialPowers.spawn(browser, [], () => {
        content.document.getElementById("search").value = "OrangeFox beta";
        content.document.getElementById("search-form").requestSubmit();
      });
      await loaded;
      is(
        new URL(browser.currentURI.spec).searchParams.get("q"),
        "OrangeFox beta",
        "Search uses the user's default engine"
      );
    });
    await withOrangeFoxPage("about:home", async browser => {
      await SpecialPowers.spawn(browser, [], () => {
        is(
          content.document.body.dataset.background,
          "copper",
          "Background survives a fresh page load"
        );
      });
    });
  } finally {
    if (addedBookmark) {
      await PlacesUtils.bookmarks.remove(addedBookmark.guid);
    }
    await SpecialPowers.popPrefEnv();
  }
});

add_task(async function test_czech_resources_and_store_suppression() {
  await SpecialPowers.pushPrefEnv({ set: [["intl.locale.requested", ""]] });
  try {
    const osPrefs = Cc["@mozilla.org/intl/ospreferences;1"].getService(
      Ci.mozIOSPreferences
    );
    Assert.deepEqual(
      Services.locale.requestedLocales,
      osPrefs.systemLocales,
      "Automatic language selection follows the native Windows language list"
    );
  } finally {
    await SpecialPowers.popPrefEnv();
  }
  ok(
    Services.locale.availableLocales.includes("cs"),
    "Czech localization is packaged"
  );
  await SpecialPowers.pushPrefEnv({
    set: [["intl.locale.requested", "cs-CZ"]],
  });
  try {
    await TestUtils.waitForCondition(
      () => Services.locale.appLocaleAsBCP47 === "cs"
    );
    await withOrangeFoxPage("about:newtab", async browser => {
      await SpecialPowers.spawn(browser, [], () => {
        is(content.document.title, "Nový panel");
        is(
          content.document.getElementById("background-settings").textContent,
          "Pozadí"
        );
      });
    });
  } finally {
    await SpecialPowers.popPrefEnv();
  }
  const { WindowsCodecSupport } = ChromeUtils.importESModule(
    "resource://gre/modules/WindowsCodecSupport.sys.mjs"
  );
  for (const version of ["6.2", "6.3", "10.0"]) {
    for (const codec of ["HEVC", "AV1"]) {
      if (version === "10.0") {
        ok(
          WindowsCodecSupport.getStoreURL(codec, "win", version)?.startsWith(
            "ms-windows-store:"
          ),
          "Store path retained on Windows 10"
        );
      } else {
        is(
          WindowsCodecSupport.getStoreURL(codec, "win", version),
          null,
          `${codec} cannot launch Store on NT ${version}`
        );
      }
    }
  }
});
