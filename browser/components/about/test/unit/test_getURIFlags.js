const contract = "@mozilla.org/network/protocol/about;1?what=newtab";
const am = Cc[contract].getService(Ci.nsIAboutModule);
const uri = Services.io.newURI("about:newtab");

function run_test() {
  test_AS_enabled_flags();
  test_8support_flags();
}

function test_8support_flags() {
  const module = Cc[
    "@mozilla.org/network/protocol/about;1?what=8support"
  ].getService(Ci.nsIAboutModule);
  const flags = module.getURIFlags(Services.io.newURI("about:8support"));
  ok(flags & Ci.nsIAboutModule.URI_SAFE_FOR_UNTRUSTED_CONTENT);
  ok(flags & Ci.nsIAboutModule.URI_MUST_LOAD_IN_CHILD);
  ok(flags & Ci.nsIAboutModule.IS_SECURE_CHROME_UI);
}

// Activity Stream, however, is e10s-capable, and should advertise it.
function test_AS_enabled_flags() {
  let flags = am.getURIFlags(uri);

  ok(flags & Ci.nsIAboutModule.URI_MUST_LOAD_IN_CHILD);
}
