# OrangeFox R4: build a předání

**Oprava R4a:** původní instalátor R4 na Windows 8/8.1 chybně odmítá start.
Sdílená funkce InstallOnInitCommon stále vyžadovala Windows 10. Použít
[opravený instalátor R4a](INSTALLER-WINDOWS81-R4A.md). Níže je historický záznam
R4; původní testy registrací tuto startovací kontrolu nepokrývaly.

31. 10. 2026, Windows x64, verze 161.0a1, BuildID **20261031215443**.
[Audit implementace a historických mechanismů](WINDOWS81-INTEGRATION.md).
Instalátor je nativní offline NSIS balíček, bez stahovacího stubu. Jde o
testovací sestavení bez Authenticode podpisu OrangeFoxu.

| Soubor na Ploše | Bajtů | SHA-256 |
| --- | ---: | --- |
| OrangeFox-Windows81-x64-setup-20261031-r4.exe | 94 970 971 | E602536C2120ACA51231918FD12F90FE20C46828737B126531AA641E797025B7 |
| OrangeFox-Windows81-x64-test-20261031-r4.zip | 141 556 020 | 2D999FF0A1C8427563272CAA063FDF40DE374901933883D57544C4F503066470 |

Zdrojové a předané kopie mají shodné hashe. R3 ZIP zůstal zachovaný se svým
původním hashem 0EC9BBE2552FA2FB57C19331ADDD18C0336096F216316F6385AD38E900D1855A.
Složka `OrangeFox-Windows81-integrace-r4` na Ploše obsahuje read-only kontrolní
skript, spouštěcí CMD a český postup pro skutečný notebook.

## Ověření výsledku

- Plný nativní build a závěrečné inkrementální buildy: úspěch. Poslední build
  dokončil bez compiler warnings; plný překlad hlásil i existující varování SDK
  a upstream kódu. BuildID byl při závěrečném překladu a balení explicitně
  zafixován proměnnou MOZ_BUILD_DATE; shoduje se v hlavičce, INI a reportu aplikace.
- NSIS fixture skutečných registračních a čisticích maker: **20 PASS, 0 FAIL**.
  Pokrývá HKCU/HKLM registraci, opakování, opravu, další instalaci, úklid,
  odmítnutí Firefox adresáře a vlastnictví bridge. Hives jsou procesově
  přesměrovány; testovací klíče byly odstraněny.
- Browser testy výchozích aplikací, PDF/protokolů, dočasných zástupců a legacy
  směrování: **139 subtestů v 5 testech, 0 chyb**. Skutečné defaulty a piny
  vývojového počítače se kvůli testům nepřepínaly.
- Xpcshell: **4 úspěšné testy**, bez neočekávaných výsledků; duplicitní Android
  varianta přeskočena. Pokryty staré i nové WinRT toast XML, oddělené native
  manifesty a vlastní bridge. Samostatný bridge běh měl 15 úspěšných subtestů.
- Zabalená aplikace: **48 PASS, 1 očekávané TODO, 0 chyb** ve třech testech
  GPU, webu a obou motivů. DirectComposition předložil skutečný nativní snímek;
  WebGL 1/2 měly hardwarový výsledek. TODO se týká odlišení skutečného starého OS.
- Zabalený D3D11 HWND fallback: **17 PASS, 0 chyb**; oba WebGL kontexty hardwarové.
- Node testy vyhodnocování GPU reportu: **23 PASS**. Formátování, vybrané linters
  a git diff --check bez chyb. Ruff kontrola původního rozsáhlého runneru navíc
  hlásí existující varování; nejde o čistý lint celého repozitáře.
- ZIP: **122 souborů, 121 ověřených payload hashů**, bez CRC chyb a souborů mimo
  manifest. Všech **108 souborů aplikačního payloadu** vybaleného z instalátoru
  je bajtově shodných s portable variantou.
- PE audit: **90 EXE/DLL instalátoru a aplikace**, bez chyb načtení tabulek.
  Hlavní EXE, XUL a mozglue deklarují minimum **6.2**; vložený manifest hlavního
  EXE obsahuje Windows 8 i 8.1. Dalších **16 + 12 vnořených PE souborů** z NSIS
  setup/helper prošlo bez hlaviček nad 6.2 a bez známých novějších importů.
- Lokální závislosti: **4 991 pojmenovaných importů**, žádný chybějící export ani
  CRT soubor. Pět MSVC DLL zachovalo validní podpis Microsoftu a původní hash;
  součástí je kompletní 41souborový downlevel UCRT.

Audit správně nadále označuje novější importy v **volitelných Windows App SDK DLL**
a metadata hlaviček dodavatelských DLL/UCRT. Jejich seznam je shodný s R3;
nebyly označeny jako funkční na 8.1. Nejde o plošnou certifikaci každého API,
forwardovaného exportu, ordinalu nebo volitelné funkce.

## Co musí ověřit skutečné Windows 8.1

Vývojové testy běžely na Windows 11 / RTX 4070 SUPER. R3 již na skutečném
Windows 8.1 notebooku potvrdilo Device2 DirectComposition a HW WebRender/WebGL
na Intelu; tento historický výsledek sám nepotvrzuje nové integrační změny R4.
WebRender, GPU sandbox a funkční HWND fallback zůstaly zachované.

R4 vyžaduje skutečný test instalace/UAC, opakované instalace, Default Programs
se zrušením i potvrzením volby, Explorer pinů a Jump Lists, doručení původního
WinRT toastu a odinstalace vedle Firefoxu. Použít
[český postup](../windows81/INTEGRACE-CTI-ME.txt); před a po jednotlivých krocích
uložit kontrolní JSON a nový GPU JSON z about:8support.

Automatický aktualizátor je vypnutý; síťový update a rollback aktualizační služby
nejsou ověřené. WinRT Share interop zůstává aktivní a kontroluje konkrétní
HRESULT; jeho použití desktopovou aplikací na 8.1 vyžaduje vlastní test.
Windows 8, aktivní NVIDIA 920M a dlouhodobá stabilita zůstávají samostatné cíle.

Změny nejsou commitnuté, pushnuté ani odeslané do CI.
