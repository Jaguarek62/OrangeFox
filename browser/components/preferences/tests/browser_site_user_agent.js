/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const {
  ENABLED_PREF,
  RULE_PREFIX,
  normalizeSiteUserAgent,
  normalizeSiteUserAgentHost,
} = ChromeUtils.importESModule(
  "chrome://browser/content/preferences/dialogs/siteUserAgent.mjs"
);

const SJS =
  "/browser/browser/components/preferences/tests/file_site_user_agent.sjs";
const MATCH = "https://test1.example.org" + SJS;
const CONTROL = "https://test2.example.org" + SJS;
const SUBDOMAIN = "https://sub1.test1.example.org" + SJS;
const OVERRIDE = "OrangeFox-Mochitest-UA/1.0";

add_task(function checkRuleInput() {
  Assert.equal(
    normalizeSiteUserAgentHost(" Test1.Example.org. "),
    "test1.example.org"
  );
  Assert.equal(
    normalizeSiteUserAgentHost("Bücher.example"),
    "xn--bcher-kva.example"
  );
  for (const host of [
    "", "*.example.org", "example.org:443", "https://example.org",
    "example.org/x", "user@example.org", "example.org%2fother.org",
    "evil.example.org\\example.org", "example..org", "example.org..",
    "127.0.0.1", "localhost", ".example.org", "-bad.example.org",
  ]) {
    Assert.equal(normalizeSiteUserAgentHost(host), null, host);
  }
  Assert.equal(normalizeSiteUserAgent("  Firefox/162.0  "), "Firefox/162.0");
  for (const agent of ["", " ", "test\r\nX-Fake: value", "\tFoo", "č", "x".repeat(513)]) {
    Assert.equal(normalizeSiteUserAgent(agent), null, JSON.stringify(agent));
  }
});

async function readBoth(url, observeWorker = false) {
  const result = await BrowserTestUtils.withNewTab(url, browser =>
    SpecialPowers.spawn(browser, [observeWorker], async workerProbe => {
      const currentURL = new content.URL(content.location.href);
      const observation = {
        header: content.document.body.textContent.trim(),
        navigator: content.navigator.userAgent,
        firstHop: currentURL.searchParams.get("from"),
      };
      if (workerProbe) {
        currentURL.search = "?dedicated-worker";
        const worker = new content.Worker(currentURL.href);
        try {
          observation.worker = await new Promise((resolve, reject) => {
            worker.addEventListener("message", event => resolve(event.data), {
              once: true,
            });
            worker.addEventListener(
              "error",
              () => reject(new Error("Dedicated Worker UA probe failed")),
              { once: true }
            );
          });
        } finally {
          worker.terminate();
        }
      }
      return observation;
    })
  );
  if (observeWorker) {
    Assert.ok(result.worker?.header, "Worker HTTP user agent was observed");
    Assert.ok(result.worker?.navigator, "Dedicated Worker.navigator was observed");
    // Record actual behavior; do not assume Window.navigator and
    // Worker.navigator use the same Gecko context.
    info(
      new URL(url).hostname + new URL(url).search + ": Worker HTTP UA=" +
      result.worker.header + "; Worker.navigator UA=" + result.worker.navigator
    );
  }
  return result;
}

function assertAligned(result, expected, message) {
  Assert.equal(result.header, expected, message + " on wire");
  Assert.equal(result.navigator, expected, message + " in document");
}

add_task(async function exactDomainAndRedirects() {
  const p = RULE_PREFIX + "test1.example.org";
  const cacheURL = MATCH + "?cache-vary-test";
  const normal = (await readBoth(cacheURL)).header;
  await SpecialPowers.pushPrefEnv({ set: [[p, OVERRIDE], [ENABLED_PREF, false]] });
  try {
    assertAligned(await readBoth(MATCH), normal, "Off by default");
    Services.prefs.setBoolPref(ENABLED_PREF, true);
    assertAligned(
      await readBoth(cacheURL),
      OVERRIDE,
      "Matching host with Vary: User-Agent"
    );
    assertAligned(await readBoth(MATCH, true), OVERRIDE, "Matching host");
    assertAligned(await readBoth(CONTROL, true), normal, "Control host");
    assertAligned(await readBoth(SUBDOMAIN), normal, "Subdomain is not implicit");
    let result = await readBoth(MATCH + "?redirect-to-control", true);
    Assert.equal(result.firstHop, OVERRIDE, "Matching first hop receives the rule");
    assertAligned(result, normal, "Redirect out of match");
    result = await readBoth(CONTROL + "?redirect-to-match", true);
    Assert.equal(result.firstHop, normal, "Unmatched first hop receives default");
    assertAligned(result, OVERRIDE, "Redirect into match");

    await SpecialPowers.pushPrefEnv({
      set: [["general.useragent.override", "Explicit-Global/1.0"]],
    });
    try {
      assertAligned(
        await readBoth(MATCH + "?global"),
        "Explicit-Global/1.0",
        "Existing explicit global pref wins"
      );
    } finally {
      await SpecialPowers.popPrefEnv();
    }

    await SpecialPowers.pushPrefEnv({
      set: [["privacy.resistFingerprinting", true]],
    });
    try {
      Services.prefs.setBoolPref(ENABLED_PREF, false);
      const privateDefault = (await readBoth(MATCH + "?rfp-baseline")).header;
      Services.prefs.setBoolPref(ENABLED_PREF, true);
      assertAligned(await readBoth(MATCH + "?rfp-rule"), privateDefault, "RFP wins");
    } finally {
      await SpecialPowers.popPrefEnv();
    }

    Services.prefs.setCharPref(p, "not safe\r\nX-Fake: value");
    assertAligned(await readBoth(MATCH + "?bad"), normal, "Unsafe pref ignored");
    Services.prefs.clearUserPref(p);
    assertAligned(
      await readBoth(cacheURL),
      normal,
      "Clearing restores default on next navigation"
    );
  } finally {
    await SpecialPowers.popPrefEnv();
  }
});
