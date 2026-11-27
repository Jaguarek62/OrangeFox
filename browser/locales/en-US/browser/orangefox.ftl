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

orangefox-update-check = Check for updates
orangefox-update-download = Download update
orangefox-update-install = Open installer
orangefox-update-checking = Checking GitHub for updates…
orangefox-update-available = Beta { $version } is available.
orangefox-update-current = No newer compatible update was found.
orangefox-update-check-failed = Unable to check GitHub. Try again later.
orangefox-update-downloading = Downloading and verifying the installer…
orangefox-update-download-failed = The installer could not be downloaded or verified. Try again.
orangefox-update-ready = Installer verified. Open it and keep your current installation folder.
orangefox-update-opening = Verifying the installer before opening…
orangefox-update-open-failed = Unable to open the verified installer. Check for updates to download it again.
