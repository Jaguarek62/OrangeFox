/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
  SearchService: "moz-src:///toolkit/components/search/SearchService.sys.mjs",
  SearchUIUtils: "moz-src:///browser/components/search/SearchUIUtils.sys.mjs",
});

const BACKGROUNDS = new Set(["orangium", "plain", "copper"]);
const BACKGROUND_PREF = "orangefox.newtab.background";

export class AboutNewTabParent extends JSWindowActorParent {
  async receiveMessage({ name, data }) {
    const page = this.manager.documentPrincipal?.URI?.spec.split(/[?#]/, 1)[0];
    if (
      !["about:home", "about:newtab"].includes(page) ||
      this.browsingContext !== this.browsingContext.top
    ) {
      throw new Error("OrangeFox New Tab requires a top-level home page");
    }

    switch (name) {
      case "OrangeFoxNewTab:GetState":
        return this.getState();
      case "OrangeFoxNewTab:Search": {
        if (typeof data !== "string" || !data.trim() || data.length > 4096) {
          throw new Error("Invalid search terms");
        }
        const browser = this.browsingContext.top.embedderElement;
        await lazy.SearchUIUtils.loadSearch({
          window: browser.documentGlobal,
          searchText: data.trim(),
          triggeringPrincipal: this.manager.documentPrincipal,
          tab: browser.getTabBrowser().getTabForBrowser(browser),
          sapSource: "about_newtab",
        });
        return null;
      }
      case "OrangeFoxNewTab:AddShortcut": {
        if (
          typeof data?.url !== "string" ||
          data.url.length > 2048 ||
          typeof data.title !== "string" ||
          data.title.length > 200
        ) {
          throw new Error("Invalid shortcut");
        }
        const url = new URL(data.url);
        if (!["https:", "http:"].includes(url.protocol)) {
          throw new Error("Shortcuts must use HTTP or HTTPS");
        }
        await lazy.PlacesUtils.bookmarks.insert({
          parentGuid: lazy.PlacesUtils.bookmarks.toolbarGuid,
          index: 0,
          url,
          title: data.title.trim() || url.hostname,
        });
        return this.getState();
      }
      case "OrangeFoxNewTab:SetBackground":
        if (!BACKGROUNDS.has(data)) {
          throw new Error("Unknown background");
        }
        Services.prefs.setStringPref(BACKGROUND_PREF, data);
        return this.getState();
      default:
        throw new Error("Unknown OrangeFox New Tab request");
    }
  }

  async getState() {
    const shortcuts = [];
    const seen = new Set();
    await lazy.PlacesUtils.bookmarks.fetch(
      { parentGuid: lazy.PlacesUtils.bookmarks.toolbarGuid },
      bookmark => {
        if (
          shortcuts.length < 16 &&
          bookmark.url &&
          ["https:", "http:"].includes(bookmark.url.protocol) &&
          !seen.has(bookmark.url.href)
        ) {
          seen.add(bookmark.url.href);
          shortcuts.push({
            title: bookmark.title || bookmark.url.hostname,
            url: bookmark.url.href,
            hostname: bookmark.url.hostname,
          });
        }
      }
    );
    const browser = this.browsingContext.top.embedderElement;
    const isPrivate = lazy.PrivateBrowsingUtils.isBrowserPrivate(browser);
    const engine = isPrivate
      ? await lazy.SearchService.getDefaultPrivate()
      : await lazy.SearchService.getDefault();
    const background = Services.prefs.getStringPref(
      BACKGROUND_PREF,
      "orangium"
    );
    return {
      engine: engine?.name || "",
      shortcuts,
      background: BACKGROUNDS.has(background) ? background : "orangium",
    };
  }
}
