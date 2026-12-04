/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const {
  ENABLED_PREF,
  RULE_PREFIX,
  normalizeSiteUserAgent,
  normalizeSiteUserAgentHost,
} = ChromeUtils.importESModule(
  "chrome://browser/content/preferences/dialogs/siteUserAgent.mjs",
  { global: "current" }
);

function initSiteUserAgent() {
  const list = document.getElementById("siteUserAgentList");
  const host = document.getElementById("siteUserAgentHost");
  const ua = document.getElementById("siteUserAgentValue");
  const enabled = document.getElementById("siteUserAgentEnabled");
  const form = document.getElementById("siteUserAgentForm");
  const remove = document.getElementById("siteUserAgentRemove");
  const status = document.getElementById("siteUserAgentStatus");

  function setStatus(id) {
    status.dataset.l10nId = id;
    status.hidden = false;
  }

  function loadSelected() {
    host.value = list.value;
    host.disabled = !!list.value;
    ua.value = list.value
      ? Services.prefs.getCharPref(RULE_PREFIX + list.value, "")
      : "";
    remove.disabled =
      !list.value || Services.prefs.prefIsLocked(RULE_PREFIX + list.value);
  }

  function loadRules(selected = "") {
    list.replaceChildren();
    const placeholder = document.createElementNS(
      "http://www.w3.org/1999/xhtml",
      "option"
    );
    placeholder.value = "";
    document.l10n.setAttributes(placeholder, "orangefox-site-ua-new");
    list.append(placeholder);
    for (const pref of Services.prefs.getChildList(RULE_PREFIX).sort()) {
      const key = pref.slice(RULE_PREFIX.length);
      if (
        normalizeSiteUserAgentHost(key) === key &&
        Services.prefs.prefHasUserValue(pref)
      ) {
        const option = document.createElementNS(
          "http://www.w3.org/1999/xhtml",
          "option"
        );
        option.value = key;
        option.textContent = key;
        list.append(option);
      }
    }
    list.value = selected;
    loadSelected();
  }

  function reflectEnabled() {
    enabled.checked = Services.prefs.getBoolPref(ENABLED_PREF, false);
    enabled.disabled = Services.prefs.prefIsLocked(ENABLED_PREF);
  }
  reflectEnabled();
  loadRules();
  list.addEventListener("change", () => {
    status.hidden = true;
    loadSelected();
  });
  enabled.addEventListener("change", () => {
    try {
      Services.prefs.setBoolPref(ENABLED_PREF, enabled.checked);
      setStatus("orangefox-site-ua-changed");
    } catch {
      setStatus("orangefox-site-ua-write-error");
    }
    reflectEnabled();
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    const key = normalizeSiteUserAgentHost(host.value);
    const value = normalizeSiteUserAgent(ua.value);
    if (!key || !value) {
      setStatus(
        !key ? "orangefox-site-ua-invalid-host" : "orangefox-site-ua-invalid-value"
      );
      (!key ? host : ua).focus();
      return;
    }
    try {
      Services.prefs.setCharPref(RULE_PREFIX + key, value);
      loadRules(key);
      setStatus(
        enabled.checked
          ? "orangefox-site-ua-changed"
          : "orangefox-site-ua-saved-disabled"
      );
    } catch {
      setStatus("orangefox-site-ua-write-error");
    }
  });
  remove.addEventListener("click", () => {
    if (!list.value) {
      return;
    }
    try {
      Services.prefs.clearUserPref(RULE_PREFIX + list.value);
      loadRules();
      setStatus("orangefox-site-ua-changed");
      list.focus();
    } catch {
      setStatus("orangefox-site-ua-write-error");
    }
  });
}

document.addEventListener("DOMContentLoaded", initSiteUserAgent, { once: true });
