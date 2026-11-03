# OrangeFox: první nativní Windows x64 build

Historie první revize. Po skutečném testu s bílými stránkami vznikla [revize 2](BUILD-WINDOWS81-R2.md) s opravou spouštění podprocesů. Pro další nasazení použít R2.

31. 10. 2026: **nativní build, balení a vybrané testy prošly na Windows 11**. Fyzický Windows 8/8.1 ani notebook i3-4005U / 4 GB / GT 920M dosud nebyly otestované. Balíček je kandidát pro první test, nikoli potvrzení podpory cílového OS.

Zdroj: Firefox 161.0a1, `a5df22d986d4b626f771b4f8885241941601c35c`, lokální větev `orangefox/rebrand` s necommitnutými změnami OrangeFoxu. Vestavěný BuildID ověřený spuštěným prohlížečem je `20261031180205`. Generovaný doprovodný `application.ini` nese pozdější čas `20261031180255`; aplikace používá staticky zkompilovaná metadata, jak uvádí i hlavička INI.

## Build a nástroje

- Plný nativní `mach build -j20`: úspěch, přibližně 24 minut. Po opravách importů závěrečný inkrementální build také úspěšný, přibližně 72 sekund.
- `mach package`: úspěch, přibližně 139 sekund. Vytvořil ZIP, plný NSIS instalátor a en-US langpack. Pro notebook se předává ZIP doplněný o runtime; NSIS instalace nebyla testovaná.
- MozillaBuild 4.2.1, Clang 22.1.8, Rust 1.95.0 `x86_64-pc-windows-msvc`, bootstrap VS toolset 14.51, Windows SDK 10.0.28000.
- `mozconfig.orangefox`, `obj-orangefox`; aktualizátor a stahovací stub vypnuté. Nejde o artifact build: obsahuje vlastní C++ a Rust změny.
- Nástroje jsou v uživatelském `.mozbuild`. Pomocné nastavení je v ignorovaném `artifacts/orangefox-build-environment.ps1`. Trvalý uživatelský PATH nebyl ponechán změněný Rust instalátorem.

Opakování v PowerShellu z kořene checkoutu:

```powershell
. .\artifacts\orangefox-build-environment.ps1
& $orangefoxBash --login -c 'cd /c/src/OrangeFox && python3 mach build -j20' > artifacts/build-repeat.log 2>&1
& $orangefoxBash --login -c 'cd /c/src/OrangeFox && python3 mach package' > artifacts/package-repeat.log 2>&1
```

## Ověření sestavené aplikace

| Kontrola | Výsledek |
| --- | --- |
| `mach format` | Prošlo po přípravě MozillaBuild. |
| ESLint pro nové moduly a stránku | 0 chyb, 0 varování. |
| `node --test orangefox/tests/about8support.test.mjs` | 21 testů, 0 chyb. |
| Nativní `browser_about8Support.js`, headless | 15 úspěšných assertions, 0 selhání. |
| Stejný browser test nad přenosným balíčkem s přibaleným runtime | 15 úspěšných assertions, 0 selhání. |
| `test_getURIFlags.js`, xpcshell | 4/4 assertions, 0 neočekávaných výsledků. |
| Fluent parser | 25 zpráv přijato. |

Browser test opravdu načetl stránku a její aktory v sestaveném prohlížeči, provedl animované shadery WebGL 1/2, ověřil pixely `[0,255,64,255]` a `glError = 0`. Renderer na hostu byl ANGLE / NVIDIA GTX 980 / Direct3D11. Zápis přes Gecko IOUtils byl přesměrovaný na jedinečnou dočasnou složku; test ověřil počáteční i dokončený report, opakovaný běh a odmítnutí neplatného payloadu. Neplatné zprávy záměrně vyvolají chybu, aniž by poškodily uložený report. V testu nebyl vytvořen skutečný report na Ploše uživatele.

Kvůli přejmenování aplikace přidává xpcshell manifest `orangefox-appdir = "browser"` vedle původního `firefox-appdir`, aby harness našel `resource:///modules`. První pokus bez tohoto klíče selhal na chybějícím modulu; závěrečný běh již prošel.

## Skutečné PE hlavičky a importy

`inspect-windows-package.py` použil VS `dumpbin /headers /imports`, včetně delayed importů. Hlavní soubory:

| Soubor | OS / subsystem | Známé povinné post-8.1 API ze seznamu kontroly |
| --- | --- | --- |
| `orangefox.exe` | 6.2 / 6.2 | 0 |
| `mozglue.dll` | 6.2 / 6.2 | 0 |
| `xul.dll` | 6.2 / 6.2 | 0 |
| `crashreporter.exe`, `crashhelper.exe` | 6.0 / 6.0 | 0 |

První skutečný IAT odhalil povinný Win10 import `QueryUnbiasedInterruptTimePrecise` v mozglue. Nyní se načítá volitelně z KernelBase a při absenci použije existující méně přesné API. Linkování `mincore` nahradily explicitní knihovny Kernel32, Version a Synchronization. Také původní přímé DPI importy Shcore ve WinUtils a libwebrtc jsou volitelné kvůli Windows 8.

Přenosný balíček obsahuje 89 EXE/DLL. Čtečka nezaznamenala žádnou chybu. Omezený seznam post-8.1 funkcí našel 12 běžných a 6 delayed importů, všechny ve volitelných DLL Windows App SDK. Ty slouží cestě Mica/Windows 11 a `InitializeWindowsAppSDKStatics` je podmíněné `WinUtils::MicaAvailable()`. Hlavní startovací binárky tyto DLL neimportují. Zůstávají v balíčku pro novější Windows.

97 položek hlaviček nad 6.2 patří nezměněným Microsoft DLL: 81 UCRT/forwarder položek a 16 Windows App SDK položek. Není to automaticky 97 překážek loaderu. Například původní Microsoft downlevel UCRT používá OS pole 10.0. Hlavičky podepsaných dodavatelských DLL se nepřepisovaly.

Kontrola není úplný důkaz kompatibility: seznam nových API je omezený, neověřuje všechny ordinals, API-set mapování ani chování funkcí na cílovém OS. Samotná přítomnost DLL či exportu nepotvrzuje funkčnost.

## Runtime a předání notebooku

Standardní lokální `mach package` nepřibalil MSVC runtime. Testovací kopie je proto doplněná o `msvcp140.dll`, `msvcp140_1.dll` (potřebuje ONNX), `msvcp140_atomic_wait.dll`, `vcruntime140.dll` a `vcruntime140_1.dll` ze stejného bootstrapovaného x64 redistu, verze 14.51.36247.0. Nebyl použit starší C++ runtime k novému toolsetu.

App-local UCRT 10.0.10240.16384 a všech 40 forwarder DLL pocházejí z nainstalovaného Microsoft Windows SDK `Redist/ucrt/DLLs/x64`. Podpisy hlavních runtime DLL jsou platné. Kontrola všech pojmenovaných importů, které míří na přibalené knihovny, porovnala **4 991 symbolů, 0 chybějících exportů, 0 chybějících CRT DLL**. Neprochází každý forwarder až do systémové funkce.

Microsoft popisuje [app-local nasazení UCRT a jeho omezení](https://learn.microsoft.com/en-us/cpp/windows/universal-crt-deployment?view=msvc-170). Na Windows 10/11 se použije systémová UCRT i při přibalené kopii; host test tedy neprověřil běh přibalené UCRT na Windows 8.1. Systémové DLL se nemění.

Předávaný soubor na Ploše: `OrangeFox-Windows81-x64-test-20261031.zip`. Obsahuje celý prohlížeč, `Spustit-test.cmd`, české `CTI-ME.txt` a volitelný inventář. CMD vytvoří samostatný profil a otevře `about:8support`. SHA-256 se po vytvoření kopie porovná a uloží vedle ZIPu.

Na notebooku je nutné ověřit první spuštění, GPU/content procesy, skutečný HW WebRender přes HWND swapchain, oba WebGL kontexty, aktivní Intel/NVIDIA adaptér, video, DPI, uspání/probuzení a paměť při 4 GB RAM. Windows 8.0 vyžaduje ještě samostatný test. `ProcessPrng` zůstává původní, `DiscardVirtualMemory` se do alokátoru nepřidával.

## Lokální důkazy

Logy jsou v ignorovaném `artifacts/`: `build-orangefox.log`, `build-orangefox-compat-final.log`, `package-orangefox-final.log`, `test-about8support-native-final.log`, `test-about8support-packaged.log`, `test-about8support-flags-final.log`, `about8support-eslint.log`, `about8support-node-tests.txt`, `core-final-import-review.json`, `package-final-import-review.json`, `package-runtime-symbol-validation.json` a `package-runtime-signatures.json`.
