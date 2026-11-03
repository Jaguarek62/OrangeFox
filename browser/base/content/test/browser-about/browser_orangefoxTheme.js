/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

function luminance(color) {
  const components = color
    .match(/[\d.]+/g)
    .slice(0, 3)
    .map(Number);
  const linear = components.map(value => {
    value /= 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

add_task(async function test_orangefox_light_and_dark() {
  const { AddonManager } = ChromeUtils.importESModule(
    "resource://gre/modules/AddonManager.sys.mjs"
  );
  const active = (await AddonManager.getAddonsByTypes(["theme"])).find(
    theme => theme.isActive
  );
  registerCleanupFunction(async () => active?.enable());
  for (const [scheme, expected] of [
    ["light", "rgb(255, 250, 245)"],
    ["dark", "rgb(48, 39, 32)"],
  ]) {
    const theme = await AddonManager.getAddonByID(
      `firefox-compact-${scheme}@mozilla.org`
    );
    await theme.enable();
    const toolbar = document.getElementById("nav-bar");
    await TestUtils.waitForCondition(
      () => getComputedStyle(toolbar).backgroundColor === expected,
      `${scheme} warm toolbar palette applied`
    );
    const style = getComputedStyle(toolbar);
    const background = luminance(style.backgroundColor);
    const foreground = luminance(style.color);
    const contrast =
      (Math.max(background, foreground) + 0.05) /
      (Math.min(background, foreground) + 0.05);
    Assert.greaterOrEqual(contrast, 4.5, `${scheme} toolbar text contrast`);
    await TestUtils.waitForCondition(
      () =>
        getComputedStyle(document.getElementById("navigator-toolbox"))
          .backgroundColor ===
        (scheme === "light" ? "rgb(245, 233, 221)" : "rgb(37, 30, 25)"),
      `${scheme} tab strip follows the selected theme`
    );
    let folder = Services.env.get("ORANGEFOX_UI_SNAPSHOTS");
    if (AppConstants.platform === "win") {
      folder = folder.replaceAll("/", "\\");
    }
    if (folder) {
      await IOUtils.makeDirectory(folder, { ignoreExisting: true });
      const image =
        await window.browsingContext.currentWindowGlobal.drawSnapshot(
          new DOMRect(0, 0, innerWidth, innerHeight),
          1,
          "white"
        );
      const canvas = document.createElementNS(
        "http://www.w3.org/1999/xhtml",
        "canvas"
      );
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext("2d").drawImage(image, 0, 0);
      const blob = await new Promise(resolve => canvas.toBlob(resolve));
      await IOUtils.write(
        PathUtils.join(folder, `orangefox-${scheme}.png`),
        new Uint8Array(await blob.arrayBuffer())
      );
      image.close();
    }
  }
});

add_task(async function test_legacy_caption_glyphs() {
  if (AppConstants.platform !== "win") {
    return;
  }
  const root = document.documentElement;
  const hadCaption = root.hasAttribute("windows8caption");
  root.setAttribute("windows8caption", "");
  try {
    for (const [button, glyph] of [
      ["min", "0"],
      ["max", "1"],
      ["restore", "2"],
      ["close", "r"],
    ]) {
      const element = document.querySelector(`.titlebar-${button}`);
      const style = getComputedStyle(element);
      Assert.ok(
        style.fontFamily.includes("Marlett"),
        `${button} uses the system symbol font`
      );
      Assert.equal(
        style.content,
        `"${glyph}"`,
        `${button} has its caption glyph`
      );
    }
  } finally {
    root.toggleAttribute("windows8caption", hadCaption);
  }
});
