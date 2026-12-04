/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

function handleRequest(request, response) {
  const agent = request.getHeader("User-Agent");
  const prefix =
    "/browser/browser/components/preferences/tests/file_site_user_agent.sjs";
  const target = {
    "redirect-to-match": "https://test1.example.org" + prefix,
    "redirect-to-control": "https://test2.example.org" + prefix,
  }[request.queryString];
  if (typeof target == "string") {
    response.setStatusLine(request.httpVersion, 302, "Found");
    response.setHeader(
      "Location",
      target + "?from=" + encodeURIComponent(agent)
    );
    response.setHeader("Cache-Control", "no-store");
    return;
  }
  if (request.queryString == "dedicated-worker") {
    response.setHeader("Content-Type", "text/javascript; charset=utf-8");
    response.setHeader("Cache-Control", "no-store");
    response.write(
      "postMessage({ header: " + JSON.stringify(agent) +
      ", navigator: navigator.userAgent });"
    );
    return;
  }
  response.setHeader("Content-Type", "text/plain; charset=utf-8");
  response.setHeader("Vary", "User-Agent");
  response.setHeader("Cache-Control", "public, max-age=600");
  response.write(agent);
}
