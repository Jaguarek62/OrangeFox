# R4a: oprava odmítnutí instalace na Windows 8/8.1

Původní instalátor R4 obsahoval dvě různé kontroly minimálního systému.
`installer.nsi` už povoloval Windows 8, ale `InstallOnInitCommon` ve sdíleném
`common.nsh` stále vyžadoval Windows 10. Druhá kontrola proto na Windows 8.1
zobrazila kombinovanou hlášku o systému a SSE2. Původních 20 testů registrací
tuto startovací kontrolu nepokrývalo; předchozí předání instalátoru bylo chybné.

`defines.nsi.in` nyní určuje `MinSupportedWindowsCheck`. Používá jej vstupní
kontrola i sdílená funkce: Windows 8 pro x86/x64, Windows 10 pro ARM64.
Ostatní aplikace bez této definice ve sdílené funkci nadále vyžadují Windows 10.
Kontroly SSE2 a 64bitového OS pro x64 balíček zůstávají v platnosti.

## Ověření

Nový `orangefox/tests/test-installer-platform.py` kompiluje skutečné startovací
větve z vygenerovaného NSIS, zvlášť vstupní kontrolu a celý řetězec se sdílenou
kontrolou. Simuluje pouze vstupy WinVer, CPU a architektury; neinstaluje aplikaci
a nemění systémové registrace. Hlásiče a otevření webové stránky jsou nahrazeny
návratovým kódem, aby záporné testy neotevíraly dialogy.

- Na zdrojích původní R4: **18 PASS, 2 FAIL**. Přesně Windows 8 x64 a Windows 8.1
  x64 projdou první kontrolou, ale sdílená funkce je odmítne.
- Na opraveném NSIS po zabalení R4a: **20 PASS, 0 FAIL**. Windows 8/8.1/10 x64
  se SSE2 projdou; Windows 7, absence SSE2 a x86 OS pro x64 balíček jsou odmítnuty.
- Původní izolovaný test registrací a úklidu: znovu **20 PASS, 0 FAIL**.
- Build installer/helper a `mach package`: úspěch. Vybalený `setup.exe` má stejný
  SHA-256 jako nově přeložený `instgen/setup.exe` a liší se od R4.
- Všech **108 souborů aplikačního payloadu je bajtově shodných s R4**. Změna se
  týká instalátoru; prohlížeč, WinRT, HW akcelerace, WebRender a sandbox se nemění.
- Kopie nového instalátoru na Ploše má ověřený shodný hash.

Testy běžely na Windows 11 s explicitně simulovanými vstupy podmínek. Nejde
o dokončenou fyzickou instalaci na notebooku; ověřená je oprava konkrétního
chybného odmítnutí. Nový instalátor nyní potřebuje spustit na skutečném Windows 8.1.

## Předaný soubor

`OrangeFox-Windows81-x64-setup-20261031-r4a.exe`

- Velikost: **94 970 979 bajtů**.
- SHA-256: `85A8F187B5D11D6A089CFC88F869A3AE1DD623C255441F5C0151C2046EF1E502`.
- Aplikační BuildID: **20261031215443**, stejné binárky jako R4.
- Testovací instalátor bez Authenticode podpisu; vlastní OrangeFox ikona a metadata.

Použít tento nový soubor místo původního instalátoru R4. Portable ZIP R4 lze
nadále používat. [Následný test systémové integrace](../windows81/INTEGRACE-CTI-ME.txt).
