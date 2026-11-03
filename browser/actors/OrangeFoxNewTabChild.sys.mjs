/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { RemotePageChild } from "moz-src:///toolkit/actors/RemotePageChild.sys.mjs";

export class AboutNewTabChild extends RemotePageChild {
  observe(_subject, topic) {
    if (topic === "intl:l10n-sources-changed") {
      this.document?.l10n?.translateRoots();
    }
  }
}
