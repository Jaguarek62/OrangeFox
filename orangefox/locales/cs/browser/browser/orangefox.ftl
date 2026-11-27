# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# $version (String) - OrangeFox product version, for example 0.1 Beta.
orangefox-product-version = { -brand-short-name } { $version }
# $version (String) - Gecko compatibility version.
# $build (String) - Gecko build identifier.
orangefox-engine-version = Gecko { $version } · Sestavení { $build }
orangefox-experimental-warning = Toto experimentální vydání může obsahovat chyby.
orangefox-newtab-title = Nový panel
orangefox-newtab-search =
    .placeholder = Hledat na webu
    .aria-label = Hledat na webu
# $engine (String) - User-selected search engine name.
orangefox-newtab-search-engine =
    .placeholder = Hledat pomocí { $engine }
    .aria-label = Hledat pomocí { $engine }
orangefox-newtab-search-button =
    .title = Hledat
    .aria-label = Hledat
orangefox-newtab-shortcuts =
    .aria-label = Vaši zástupci
orangefox-newtab-add-shortcut = Přidat zástupce
orangefox-newtab-shortcut-name = Název
orangefox-newtab-shortcut-url = Adresa stránky
orangefox-newtab-shortcut-error = Zadejte platnou adresu stránky s protokolem HTTP nebo HTTPS.
orangefox-newtab-background-button = Pozadí
orangefox-newtab-background-title = Vyberte pozadí
orangefox-newtab-background-orangium = Orangium
orangefox-newtab-background-plain = Jednoduché
orangefox-newtab-background-copper = Měděné
orangefox-newtab-save = Uložit
orangefox-newtab-cancel = Zrušit
orangefox-newtab-done = Hotovo
# Keep this experimental-release notice in English in every locale.
orangefox-newtab-watermark = OrangeFox Experimental release may contain bugs!
orangefox-newtab-error = Akci se nepodařilo dokončit. Zkuste to znovu.

orangefox-tab-memory-estimate = Odhad paměti: { NUMBER($memory, maximumFractionDigits: 1) } MiB
    .title = Přibližný podíl paměti obsahových procesů této karty. Sdílená paměť se dělí mezi karty; paměť prohlížeče a GPU není zahrnuta.
orangefox-tab-memory-unavailable = Odhad paměti není dostupný

orangefox-update-check = Vyhledat aktualizace
orangefox-update-download = Stáhnout aktualizaci
orangefox-update-install = Otevřít instalátor
orangefox-update-checking = Hledají se aktualizace na GitHubu…
orangefox-update-available = Je dostupná beta { $version }.
orangefox-update-current = Žádná novější kompatibilní aktualizace nebyla nalezena.
orangefox-update-check-failed = GitHub se nepodařilo zkontrolovat. Zkuste to později.
orangefox-update-downloading = Instalátor se stahuje a ověřuje…
orangefox-update-download-failed = Instalátor se nepodařilo stáhnout nebo ověřit. Zkuste to znovu.
orangefox-update-ready = Instalátor je ověřený. Otevřete ho a ponechte stávající složku instalace.
orangefox-update-opening = Instalátor se před otevřením znovu ověřuje…
orangefox-update-open-failed = Ověřený instalátor se nepodařilo otevřít. Znovu vyhledejte aktualizace a stáhněte ho.
