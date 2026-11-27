# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# $version (String) - OrangeFox product version, for example 0.1 Beta.
orangefox-product-version = { -brand-short-name } { $version }
# $version (String) - Gecko compatibility version.
# $build (String) - Gecko build identifier.
orangefox-engine-version = Gecko { $version } · Build { $build }
orangefox-experimental-warning = This experimental release may contain bugs.
orangefox-newtab-title = New Tab
orangefox-newtab-search =
    .placeholder = Search the web
    .aria-label = Search the web
# $engine (String) - User-selected search engine name.
orangefox-newtab-search-engine =
    .placeholder = Search with { $engine }
    .aria-label = Search with { $engine }
orangefox-newtab-search-button =
    .title = Search
    .aria-label = Search
orangefox-newtab-shortcuts =
    .aria-label = Your shortcuts
orangefox-newtab-add-shortcut = Add shortcut
orangefox-newtab-shortcut-name = Name
orangefox-newtab-shortcut-url = Website address
orangefox-newtab-shortcut-error = Enter a valid HTTP or HTTPS website address.
orangefox-newtab-background-button = Background
orangefox-newtab-background-title = Choose a background
orangefox-newtab-background-orangium = Orangium
orangefox-newtab-background-plain = Plain
orangefox-newtab-background-copper = Copper
orangefox-newtab-save = Save
orangefox-newtab-cancel = Cancel
orangefox-newtab-done = Done
# Keep this experimental-release notice in English in every locale.
orangefox-newtab-watermark = OrangeFox Experimental release may contain bugs!
orangefox-newtab-error = This action could not be completed. Please try again.

orangefox-tab-memory-estimate = Estimated memory: { NUMBER($memory, maximumFractionDigits: 1) } MiB
    .title = An approximate share of the memory used by this tab's content processes. Shared memory is divided between tabs; browser and GPU memory are excluded.
orangefox-tab-memory-unavailable = Memory estimate unavailable

orangefox-diagnostics-heading = Beta diagnostics
orangefox-diagnostics-description = OrangeFox sends a daily technical report with your Windows version, hardware categories and graphics error counts. It uses a random installation ID. It does not include browsing activity or file paths.
orangefox-diagnostics-toggle = Send technical diagnostics
orangefox-diagnostics-unconfigured = This build has no diagnostic server configured.
orangefox-diagnostics-change-error = The diagnostic setting could not be saved.
orangefox-diagnostics-notice = This beta starts sending technical diagnostics after 24 hours. You can turn off sending in diagnostic settings.
orangefox-diagnostics-settings = Diagnostic settings
orangefox-diagnostics-disable = Turn off sending
