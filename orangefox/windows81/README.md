# Test OrangeFoxu na Windows 8.1

Použít opravený offline instalátor **`OrangeFox-Windows81-x64-setup-20261031-r4a.exe`**; [R4a opravuje druhou kontrolu OS](../audit/INSTALLER-WINDOWS81-R4A.md), která v původním instalátoru R4 chybně požadovala Windows 10. Portable **`OrangeFox-Windows81-x64-test-20261031-r4.zip`** lze nadále používat. Pro instalaci, asociace, piny, Jump Lists a původní WinRT notifikace použít [postup integrace](INTEGRACE-CTI-ME.txt) a [audit změn](../audit/WINDOWS81-INTEGRATION.md). Kód grafiky se v R4a nemění.

Cílový stroj: Windows 8.1, i3-4005U, 4 GB RAM, GeForce 920M; pokud je aktivní také Intel HD 4400, zaznamenat oba adaptéry a zvlášť ověřit použitou grafiku. Windows 8 je další cílová konfigurace, kterou test na 8.1 nenahrazuje.

[Skutečný test R3](../audit/VALIDATION.md) již na tomto notebooku potvrdil automatickou Device2 DirectComposition prezentaci a hardwarový WebRender/WebGL na Intelu. NT verze i User-Agent správně uvádějí 6.3. NVIDIA nebyla aktivní; další testy proto rozlišovat podle skutečně použitého adaptéru.

## Příprava balíčku

Přenést celý testovací ZIP, rozbalit do zapisovatelné složky a spustit `Spustit-test.cmd`. Vytvoří samostatný `test-profile` a otevře `about:8support`. Součástí jsou MSVC runtime a app-local UCRT; systémové DLL se nepřepisují. Samotný `orangefox.exe` nestačí. MSIX ani stahovací stub nejsou cestou pro tento test.

Revizi 3 rozbalit do nové složky. Při bílé stránce zavřít tento OrangeFox a použít `Spustit-diagnostiku.cmd`. Získá inventář a zapne logy `SandboxBroker` a `ChildProcessLifecycle` do `results`, takže lze vyšetřit i chybu před vytvořením obsahové stránky. Po pokusu prohlížeč zavřít a předat obsah `results`; běh nic automaticky neodesílá.

Pokud automatická DirectComposition cesta na notebooku selže, zavřít prohlížeč a použít `Spustit-test-HWND.cmd`. Má vlastní profil a vypne pouze DirectComposition prezentaci; WebRender, D3D11 a GPU sandbox zůstávají zapnuté. `Spustit-test-Device2.cmd` je samostatný srovnávací běh přes starší továrnu. Z každého běhu uložit vlastní JSON. Standardní `Spustit-test.cmd` žádné GPU preference nevynucuje.

Před předáním zkontrolovat PE verze a běžné i delayed importy **všech dodávaných EXE/DLL**, včetně Rust nástrojů a CRT/UCRT. Zdrojový audit importní tabulku budoucího buildu nenahrazuje. Startovací skript kontroluje hlavičky a SHA-256 jen čtyř hlavních binárek; další závislosti může odhalit až importní kontrola nebo samotný loader.

## Test přímo v prohlížeči: about:8support

Otevřít `about:8support` a stisknout **Run GPU test and save to Desktop**. Obě animace trvají přibližně šest sekund dohromady; po celou dobu ponechat kartu a okno viditelné. Není potřeba PowerShell ani jiný nástroj.

Stránka přímo na systémovou Plochu uloží `OrangeFox-8support-<datum>-<id>.json`. Soubor obsahuje verzi sestavení, OS, CPU/RAM, adaptéry a ovladače, grafické funkce a rozhodovací log před testem i po něm a výsledky WebGL 1/2: renderer, shadery, ověření pixelů, snímky/čas, chyby a případnou ztrátu kontextu. Při chybě zápisu nabízí opakovat uložení.

Vyhodnocení `pass` vyžaduje hardwarový WebRender, D3D11 bez WARP a úspěšné kreslení obou WebGL testů na rozpoznaném hardwarovém D3D11 rendereru. Softwarový WebRender s D3D11 prezentací stále znamená software. Skrytá karta, timeout nebo zamaskovaný renderer nedávají falešné potvrzení akcelerace. FPS jsou orientační; nejde o srovnávací benchmark ani o test HW dekódování videa.

Základní soubor se zapíše ještě před spuštěním shaderů. Pokud test způsobí pád, poslat i tento neúplný JSON se `stage: started` a popis pádu. Dokončený test má `stage: complete` a `evaluation`. Nic se nikam neodesílá automaticky.

## Volitelný PowerShell inventář a měření paměti

Zkopírovat `Start-HardwareTest.ps1` a [probe-windows-exports.ps1](../audit/probe-windows-exports.ps1) do stejné složky. Skript funguje i přímo z tohoto checkoutu. Použít běžný Windows PowerShell, na 64bitovém OS jeho 64bitovou verzi. Není potřeba Python, Node ani kompilátor.

Nejprve lze získat pouze inventář, i před dostupností buildu:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start-HardwareTest.ps1
```

Po rozbalení úplného balíčku, například do `D:\OrangeFox`, zavřít procesy tohoto sestavení a spustit:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start-HardwareTest.ps1 -ApplicationDirectory D:\OrangeFox -MonitorSeconds 600
```

Každý běh vytvoří vlastní složku `results`, uloží OS/CPU/RAM/GPU/ovladače a exporty vybraných systémových DLL. Při zadání aplikace ověří hlavní PE hlavičky, založí nový profil, otevře `about:support` a každých pět sekund zaznamená private bytes, working set a kumulativní CPU čas procesů z adresáře sestavení. Žádné preference pro vynucení GPU nebo oslabení sandboxu nenastavuje. Po skončení měření prohlížeč sám neukončuje.

## Podmínky prvního úspěšného testu

1. Prohlížeč se otevře bez chyby chybějící DLL/procedury a zvládne restart se stejným testovacím profilem. Při chybě uložit přesný text a název DLL/funkce; nepřepisovat systémové DLL.
2. V `about:support` uložit text přes „Kopírovat text do schránky“ do výsledkové složky. Zkontrolovat hardwarový WebRender, aktivní GPU, ANGLE/D3D11 a rozhodovací log. Software WebRender, WARP ani Basic Render Driver nejsou úspěch HW akcelerace. Plošný důvod `FEATURE_FAILURE_DCOMP_LEGACY_WINDOWS` už revize 3 nevytváří; konkrétní HRESULT a zvolená prezentace jsou v JSON pod `directComposition.evidence`. Nedostupnost novějších volitelných rozhraní sama není důvod odmítnout Device2. Pokud nefunguje potřebná nativní cesta, musí zůstat použitelný hardwarový HWND compositor.
3. Na [WebGL 1 testu](https://get.webgl.org/) i [WebGL 2 testu](https://get.webgl.org/webgl2/) musí běžet otáčející se krychle. Ověřit renderer v `about:support`; samotná krychle nerozlišuje HW a software.
4. Vyzkoušet scrollování, změnu velikosti okna, fullscreen a lokální SDR video H.264 1080p. U videa zaznamenat plynulost a CPU zátěž; HW dekódování ověřit zvlášť podle podpory kodeku a dekodéru. Akcelerace WebRenderu sama o sobě HW dekódování nepotvrzuje. Blokace VP8 na Haswell zůstává zachovaná.
5. Vyzkoušet nastavené DPI, přesun mezi monitory při rozdílném DPI, uspání/probuzení a několik běžných karet. Zaznamenat chyby GPU/content procesů, celkovou paměť a chování při paměťovém tlaku na 4 GB RAM.
6. Pokud notebook dovoluje výběr adaptéru, zopakovat se stejnou verzí buildu na Intelu i NVIDIA a použít oddělené výsledkové složky. Nejprve zjistit výchozí výběr, nic hromadně nevynucovat přes preference.

`hardware-exports.json`, `session.json`, `binaries.json`, `process-memory.csv` a text `about:support` tvoří podklady pro další opravy. Existence exportu nepotvrzuje správné chování API. Inventář z Windows 11 nepotvrzuje kompatibilitu s Windows 8.1. CSV není měření GPU zátěže ani celkové spotřeby systémové paměti.
