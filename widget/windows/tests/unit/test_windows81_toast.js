/* Any copyright is dedicated to the Public Domain.
 * https://creativecommons.org/publicdomain/zero/1.0/ */

function checkToastXml(forceLegacy) {
  do_get_profile();
  Cc["@mozilla.org/xre/directory-provider;1"].getService(Ci.nsIXREDirProvider);
  const service = Cc["@mozilla.org/system-alerts-service;1"].getService(
    Ci.nsIWindowsAlertsService
  );
  const alert = Cc["@mozilla.org/alert-notification;1"].createInstance(
    Ci.nsIAlertNotification
  );
  alert.init(
    "orangefox-native-test",
    "",
    "OrangeFox",
    "Windows native notification",
    true,
    "",
    "",
    "",
    "",
    Services.scriptSecurityManager.getSystemPrincipal(),
    false,
    true,
    true,
    []
  );
  const xml = service.getXmlStringForWindowsAlert(
    alert,
    "orangefox-test",
    forceLegacy
  );
  const document = new DOMParser().parseFromString(xml, "application/xml");
  Assert.equal(
    document.querySelector("parsererror"),
    null,
    "Valid native toast XML"
  );
  Assert.equal(
    document.querySelector("audio").getAttribute("silent"),
    "true",
    "Preserves silent notification choice"
  );
  const template = document.querySelector("binding").getAttribute("template");
  if (!forceLegacy && Services.sysinfo.isWindows10BuildOrLater(10240)) {
    Assert.equal(template, "ToastGeneric", "Newer Windows retains its layout");
  } else {
    Assert.equal(
      template,
      "ToastText03",
      "Uses the original Windows 8 toast template"
    );
    Assert.equal(
      document.querySelector("actions"),
      null,
      "Omits newer action schema"
    );
    Assert.equal(
      document.documentElement.hasAttribute("scenario"),
      false,
      "Omits the newer reminder scenario"
    );
  }
}

add_task(function test_native_toast_xml_for_host_version() {
  checkToastXml(false);
});

add_task(function test_original_windows8_toast_xml() {
  checkToastXml(true);
});
