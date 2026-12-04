/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Values are local to the browser profile. These dynamically named string
 * prefs have no defaults and aren't exposed to web content processes.
 */
export const RULE_PREFIX = "orangefox.compat.siteUserAgent.";
export const ENABLED_PREF = "network.http.orangefox-site-user-agent.enabled";

export function normalizeSiteUserAgentHost(value) {
  const input = value.trim().replace(/\.$/, "");
  // Accept a hostname, not a URL, IP, wildcard, or request pattern.
  if (!input || /[\s\u0000-\u001f\u007f:/?#@\\%*<>\[\]_]/u.test(input)) {
    return null;
  }

  let host;
  try {
    host = new URL("https://" + input).hostname;
  } catch {
    return null;
  }
  const labels = host.split(".");
  if (
    host.length > 253 ||
    labels.length < 2 ||
    /^\d+$/.test(labels.at(-1)) ||
    !labels.every(label =>
      /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)
    )
  ) {
    return null;
  }
  return host;
}

export function normalizeSiteUserAgent(value) {
  // Unlike trim(), deliberately reject control bytes before normalization.
  if (value.length > 512 || /[^\u0020-\u007e]/u.test(value)) {
    return null;
  }
  return value.trim() || null;
}
