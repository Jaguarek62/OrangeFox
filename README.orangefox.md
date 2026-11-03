# OrangeFox

Aktuální aktualizace rozhraní: **[OrangeFox 0.1 Beta, R5](orangefox/audit/ORANGEFOX-01-BETA.md)**.
Výchozí tmavý Orangium, automatický jazyk Windows s dodanou češtinou,
minimalistická nová karta a vysvětlení místo nefunkční instalace kodeků přes
Store na Windows 8/8.1. Webová kompatibilita zůstává Firefox/Gecko 161.

Lokální desktopový rebrand Firefoxu s opravami pro Windows 8/8.1. [Report R3 ze skutečného notebooku](orangefox/audit/VALIDATION.md) potvrdil na Windows 8.1 nativní DirectComposition přes Device2 a hardwarový WebRender i WebGL 1/2 na Intelu. NVIDIA, Windows 8 a dlouhodobá stabilita vyžadují vlastní ověření.

Revize 4 doplňuje [integraci Windows 8/8.1](orangefox/audit/WINDOWS81-INTEGRATION.md): vlastní registrace instalátoru a asociací, nativní Default Programs, historické Shell připínání a původní WinRT notifikace. Zachovává sjednocenou řadu karet, oranžové motivy, pravdivou NT verzi a [DirectComposition podle schopností zařízení](orangefox/audit/DIRECTCOMPOSITION-WINDOWS81.md). D3D11 HWND fallback, WebRender a GPU sandbox zůstávají zachované.

[Build, balíčky a přesný rozsah ověření R4](orangefox/audit/BUILD-WINDOWS81-R4.md).

R5 zahrnuje také [R4a: opravu druhé kontroly minimálního OS](orangefox/audit/INSTALLER-WINDOWS81-R4A.md). Původní instalátor R4 chybně vyžadoval Windows 10 ve sdílené startovací funkci. Portable R4 tímto odmítnutím instalátoru dotčený není.

Zdroj: https://github.com/mozilla-firefox/firefox

- Veřejná hlavní větev: `win8-11`; samostatný vývoj kompatibility: `vista-7`.
- Výchozí commit: `a5df22d986d4b626f771b4f8885241941601c35c`.
- Datum přípravy: 31. 10. 2026.
- `vista-7` zatím není funkční port; obě větve vycházejí ze stejného základu OrangeFox 0.1 Beta.

## Připravený rebrand

- Název produktu, výrobce a základ názvu profilu: OrangeFox.
- Název programu: `orangefox`, na Windows `orangefox.exe`.
- Distribuční ID: `org.orangefox`; macOS bundle ID: `org.orangefox.browser`.
- Výchozí branding: `browser/branding/orangefox`.
- Lokalizační názvy v souborech Fluent i properties, wordmark a dialog O aplikaci.
- Windows instalační názvy, Start ikony, souborové ikony a MSIX dlaždice.
- macOS ikony ve formátu ICNS; pro tento branding se používá klasická ICNS ikona místo původního Nightly katalogu `Assets.car`.
- Vypnutý aktualizátor. Nejsou nastavené adresy pro stahovací stub instalátor OrangeFoxu; budoucí balíčky se nemají nahrazovat Firefoxem od Mozilly.

Konfigurace je v [mozconfig.orangefox](mozconfig.orangefox). Lokální ignorovaný soubor `.mozconfig` ji automaticky načítá. Nativní x64 build používá `orangefox.exe` a branding OrangeFox. Systémová integrace instalátoru a chování na cílovém Windows 8.1 vyžadují samostatný test.

Rebrand se týká desktopového prohlížeče. Android/Fenix zůstává upstream. Interní názvy Firefox/Gecko, ID pro kompatibilitu doplňků, původní licenční informace a služby Mozilly zůstávají zachované. V repozitáři proto záměrně nadále existují upstream názvy i původní alternativní brandingy.

## Ikony

Hlavní i soukromá ikona byly vygenerovány vestavěným nástrojem `image_gen`. Oba původní PNG soubory jsou průhledné. Převody velikostí a formátů provádí lokální exportní skript.

- [Hlavní master PNG](orangefox/assets/orangefox-master.png)
- [Soukromé prohlížení PNG](orangefox/assets/orangefox-private-master.png)
- [Windows ICO](orangefox/assets/orangefox.ico), 9 velikostí od 16 do 256 px
- [macOS ICNS](orangefox/assets/orangefox.icns), 7 velikostí od 16 do 1024 px
- [Přesné prompty obou generování](orangefox/IMAGE-PROMPTS.txt)
- Aplikační PNG: `browser/branding/orangefox/default{16,22,24,32,48,64,128,256,512,1024}.png`.

Další odvozené soubory jsou přímo v [brandingu](browser/branding/orangefox), včetně `content`, `msix/Assets` a instalační grafiky. SVG wordmark je převedený na křivky; SVG aplikační znak obsahuje vložený PNG.

Opětovný export na Windows, bez kompilace prohlížeče:

```powershell
.\orangefox\export-icons.ps1
```

## Ověření

Statická kontrola zahrnuje dokončený checkout, rozměry grafiky, průhlednost, strukturu ICO/ICNS, XML/SVG, odkazy branding manifestu a `git diff --check`. Výsledky jsou v [veřejném souhrnu ověření](orangefox/audit/VALIDATION.md).

[Výsledky buildu](orangefox/audit/BUILD-WINDOWS81-RESULTS.md) oddělují ověření na vývojovém Windows 11 od dosud neprovedeného testu na fyzickém Windows 8.1. Linux a macOS nebyly sestaveny.

## Cíl Windows 8 / 8.1

[Audit kompatibility a DiscardVirtualMemory](orangefox/audit/WINDOWS-8-AUDIT.md) obsahuje konkrétní překážky, požadavky pro HW akceleraci a skript pro čtení exportů cílových Windows. PE subsystem minimum v konfiguraci linkeru je nyní 6.2; kompatibilita celé aplikace zatím nebyla ověřena.

[Provedené zdrojové opravy](orangefox/audit/WINDOWS-8-CHANGES.md) zahrnují volitelná Win10 API, DPI fallbacky, D3D11/ANGLE HWND cestu a OS brány instalátoru. [Návod a skript pro první test na Windows 8.1](orangefox/windows81/README.md) používají nový profil a zaznamenávají HW, exporty DLL a paměť procesů. Stahovací stub je v `mozconfig.orangefox` výslovně vypnutý. Hlavní EXE/DLL prošly kontrolou skutečných PE hlaviček a importů; ta nenahrazuje běh na cílovém OS.

Sestavení obsahuje stránku `about:8support`. Tlačítko spustí WebGL 1/2 test v obsahovém procesu a uloží JSON s výsledkem, grafickým rozhodovacím logem a údaji o stroji přímo na Plochu. Nativní test ověřil shadery, pixely, předání zpráv a zápis reportu. Stránka v upstream Firefoxu dostupná není.
