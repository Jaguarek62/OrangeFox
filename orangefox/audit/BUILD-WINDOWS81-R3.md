# OrangeFox Windows 8/8.1: revize 3

31. 10. 2026. Nativní Windows x64 build, BuildID **20261031192234**.
Balíček: `OrangeFox-Windows81-x64-test-20261031-r3.zip`.

Následný [report ze skutečného notebooku](VALIDATION.md) potvrdil
automatickou nativní DirectComposition přes Device2, hardwarový WebRender
a WebGL 1/2 na Windows 8.1 / Intel HD Graphics. Níže zůstává oddělený záznam
vývojových testů a kontroly původně předaného balíčku.

## Výsledek změn

DirectComposition už není odmítané plošnou podmínkou Windows < 10. Nová cesta
zkouší konkrétní exporty, Device2/DesktopDevice, Visual2, Commit a interop
kompozičních ploch s ANGLE. Novější Device3/4/5 rozšíření jsou volitelná.
Při neúspěšné inicializaci nebo připojení základního swapchainu zůstává existující
hardwarový D3D11 HWND compositor. WebRender ani GPU sandbox se nevypínají.
[Přesný rozbor rozhraní, příčiny R2 a omezení testů](DIRECTCOMPOSITION-WINDOWS81.md).

Karty a ovládání okna jsou v jedné řadě. Na 8.x používá ovládání systémové
symboly Marlett; jde o integrované ovládání prohlížeče, nikoli samostatný
Windows non-client titulkový pruh z R2. Vestavěné světlé a tmavé motivy mají
oranžové akcenty, teplé neutrální plochy a ověřený kontrast textu toolbaru.
Vlastní motivy a systémové forced colors nejsou těmito barvami přepsané.

V přejmenovaném EXE je nyní výslovně vložený aplikační manifest. JSON odděluje
kompatibilní a skutečnou verzi NT z PE resource načteného ntdll. HTTP User-Agent
a navigator.oscpu používají skutečnou verzi NT, tedy 6.2 na Windows 8 a 6.3 na
Windows 8.1. Zůstává kompatibilní token Firefox pro weby rozpoznávající Gecko.

## Ověření na vývojovém Windows 11 / RTX 4070 SUPER

| Běh | Výsledek |
| --- | --- |
| Device2 + WIN8RTM, nativní okno, GPU/report, HTTP/HTTPS/PNG, oba motivy, sandbox FS | 4 testy, 85 PASS + 1 očekávané TODO, 0 neočekávaných |
| Hardwarový HWND + WIN8RTM, GPU/report, HTTP/HTTPS/PNG, sandbox FS | 3 testy, 73 PASS, 0 neočekávaných |
| Hotový přenosný balíček, výchozí Device3, stejné 4 testy | 84 PASS + 1 očekávané TODO, 0 neočekávaných |
| Hotový balíček, samostatně HWND GPU test + WIN8RTM | 17 PASS, 0 neočekávaných |
| Hotový balíček, headless `--verify` UA/web testu, včetně chaos režimu | 690 kontrol, 30 spuštění testu, 0 neočekávaných |
| Node testy validace a vyhodnocení GPU reportu | 23 PASS, 0 FAIL |

Device2 report dokládá `factory=2`, `Device2/DesktopDevice ready`, úspěšný
probe povinných operací a **`native swapchain Present succeeded`**. WebGL 1/2
ověřily správné pixely bez GL chyby a výsledek reportu je `pass` s hardwarovým
WebRenderem. HWND report má `hardware D3D11 HWND` a také hardwarový `pass`.
V balíčku prošla i výchozí továrna Device3 s novějšími texturami.

Verifikační test nezaměňuje kompatibilní číslo 6.2 za skutečnou verzi kernelu:
v režimu WIN8RTM zůstává skutečný kernel hostu 10.0 a toto číslo bylo nezávisle
požadované testem pro HTTP i navigator. Běžný zabalený běh správně hlásil 10.0
i přes standardní systémová API po opravě manifestu.

Mach build i package prošly. Kontrolované JS/CSS lintry, format,
`git diff --check` a reverzní aplikovatelnost sandboxového vendor patche prošly.
Při překompilování fontů se objevilo stávající varování v gfxDWriteFontList;
nesouvisí s novou prezentací. Závěrečný build compositoru prošel bez varování.

## Kontrola přenosného balíčku

- Skutečné PE hlavičky/importy: 89 souborů, 0 chyb inspekce.
- Hlavní orangefox.exe, mozglue.dll a xul.dll: OS/subsystem minimum 6.2.
- Rust crashreporter/pingsender: 6.0.
- Vložený manifest v hotové EXE má deklarace Windows 8 a 8.1.
- 4 991 pojmenovaných importů mezi přibalenými DLL: 0 chybějících exportů.
- Přibaleno 5 MSVC DLL s platnými podpisy a 41 app-local UCRT DLL.
- 97 metadat PE verzí nad 6.2 pochází z vendor DLL; není to samo o sobě důkaz
  blokace loaderu. Kontrolovaný seznam novějších importů našel 12 běžných a 6
  delayed importů pouze ve volitelných Windows App SDK knihovnách pro nové OS.
  Kontrola neslibuje úplnost systémových API-setů, ordinalů ani všech forwarderů.

Lokální podklady jsou v `artifacts/`: `build-orangefox-r3-presentation.log`,
`package-orangefox-r3.log`, `test-orangefox-r3-device2-final.log`,
`test-orangefox-r3-hwnd-final.log`, `test-orangefox-r3-packaged.log`,
`test-orangefox-r3-packaged-hwnd.log`, `test-orangefox-r3-ua-verify.log`,
`r3-device2-report.json`, `r3-packaged-report.json`, `r3-packaged-hwnd-report.json`,
`package-final-import-review-r3.json` a `package-runtime-validation-r3.json`.

## Následné ověření na notebooku a zbývající rozsah

Vývojové testy Windows 8.1 a ovladače notebooku neemulovaly. Nový skutečný
report R3 ale již potvrzuje Device2/DesktopDevice, Visual2/Commit a nativní
swapchain Present na Intelu pod NT 6.3 build 9600. Export továrny Device3 chybí
a QI na volitelné Device4 vrací E_NOINTERFACE; základní compositor funguje.
Podrobnosti a hranice výsledku jsou v [záznamu hardwarového testu](VALIDATION.md).

Rozbalit R3 do nové složky, spustit `Spustit-test.cmd` a poslat nový JSON
z about:8support. Při problému zavřít prohlížeč a zopakovat přes
`Spustit-test-HWND.cmd`, který má vlastní profil a ponechává WebRender i
GPU sandbox. Volitelný `Spustit-test-Device2.cmd` má třetí samostatný profil.
R2 ZIP nebyl přepsán. Fyzické Windows 8, oba adaptéry, video, uspání a delší
provoz na 4 GB RAM vyžadují samostatné ověření.
