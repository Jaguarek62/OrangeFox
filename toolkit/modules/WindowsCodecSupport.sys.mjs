/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";

export const WindowsCodecSupport = {
  getStoreURL(
    codec,
    platform = AppConstants.platform,
    version = Services.sysinfo.getProperty("version")
  ) {
    if (platform !== "win" || Services.vc.compare(version, "10.0") < 0) {
      return null;
    }
    const product = {
      AV1: "9MVZQVXJBQ9V",
      HEVC: "9NMZLZ57R3T7",
    }[codec];
    return product ? `ms-windows-store://pdp/?ProductId=${product}` : null;
  },
};
