# OrangeFox: audit Windows 8 / 8.1

Stav k 31. 10. 2026. Audit zdrojů Firefoxu 161.0a1, commit `a5df22d986d4b626f771b4f8885241941601c35c`, lokální větev `orangefox/rebrand`.

**Tato větev zatím nemá ověřenou podporu Windows 8/8.1.** Nativní x64 build s PE minimem 6.2 již prošel, stejně jako test stránky `about:8support` na Windows 11. [Výsledky buildu a importní kontroly](BUILD-WINDOWS81-RESULTS.md) doplňují tento původní zdrojový inventář. Běh na cílovém HW zůstává neověřený. Viz [provedené změny](WINDOWS-8-CHANGES.md) a [první fyzický test](../windows81/README.md).

## Rozsah a přesnost

- Inventář celého verzovaného stromu: 486 048 souborů.
- Hlavní průchod: 268 018 textových souborů, 2 064 702 250 bajtů.
- Doplňkový průchod konfiguracemi, include soubory, IDL, projektovými soubory a patchi: 37 386 textových souborů, 108 146 566 bajtů.
- Celkem načteno 305 404 textových souborů, 2 172 848 816 bajtů. Žádné chyby čtení ani přeskočené nadměrné soubory v těchto skupinách.
- Samostatně prohlédnuto 65 verzovaných `.exe`, `.dll` a `.sfx` kandidátů. Čtečka načetla 55 PE souborů, 10 kandidátů odmítla; jednotlivé výsledky a důvody jsou v inventáři.
- Zahrnuty jsou vlastní komponenty, závislosti, Rust bindingy a testy. Deklarace nepoužitého API ani testovací fixture se nepočítají automaticky jako problém produktu.
- Zbytek inventáře tvoří další přípony: mimo jiné webové testy HTML, grafika, fonty a binární data. Nejde o ruční přečtení každého řádku všech souborů ani o důkaz nepřítomnosti dalších chyb.

Výsledky pravidel: `static/coverage.json`, `static-supplement/coverage.json`, jednotlivé JSON seznamy v těchto adresářích a `tracked-pe-headers.json`. Skupina `new_api` zahrnuje kandidáty k prověření, včetně API dostupných už ve Windows 8; její název neznamená prokázanou nekompatibilitu.

Vyhledávání probíhalo také přes `searchfox-cli`; záznamy jsou v `searchfox/`. Rozhodující nálezy byly ověřeny v místním checkoutu. U běžných dotazů je nutné odlišit symbolové hledání od `text:` hledání, které například našlo použití `MEM_RESET` v GC.

Žádný Firefox build, configure ani test zkompilovaného prohlížeče nebyl spuštěn. Pokus spustit `mach bootstrap` skončil ještě na chybějícím Pythonu. Pro hledání byl stažen hotový `searchfox-cli` do uživatelské cache, bez kompilace.

## Nálezy výchozího checkoutu a stav po opravách

| ID | Oblast | Nález ve výchozím checkoutu | Stav po zdrojových opravách |
| --- | --- | --- | --- |
| W8-01 | PE minimum | `win32_subsystem_version` ve [windows.configure](../../build/moz.configure/windows.configure) vracelo `10.0`. Používají je GUI, console i sdílené knihovny v konfiguraci clang-cl. | Změněno na `6.2`; binární výstup nevznikl. |
| W8-02 | Povinný Win10 import v XUL | `CreateHeterogeneousCpuInfo` v [WindowsHeterogeneousCpuInfo.cpp](../../hal/windows/WindowsHeterogeneousCpuInfo.cpp) volá přímo `GetSystemCpuSetInformation`. Soubor je pro WINNT zahrnut v [hal/moz.build](../../hal/moz.build) do `xul`. Na 8/8.1 tato funkce není; změna PE verze import neopraví. | Opraveno ve zdroji: dynamické načtení, při absenci `Nothing()`. Budoucí importní tabulka neověřená. |
| W8-03 | Hardwarový compositor | `LoadDcomp` v [DeviceManagerDx.cpp](../../gfx/thebes/DeviceManagerDx.cpp) vyžaduje pouze Device2, ale `CreateDirectCompositionDeviceLocked` zavolá pointer `sDcompCreateDevice3Fn` bez kontroly. Na systému s Device2 a bez Device3 se pokusí zavolat null pointer; SEH větev navíc opouští celou funkci místo pokračování fallbackem. | Opraveno ve zdroji: kontrola Device3 a pokračování na Device2; na 8.x je pro první test zvolen HWND compositor. |
| W8-04 | Následný pád inicializace HW WebRenderu | [DCLayerTree::Create](../../gfx/webrender_bindings/DCLayerTree.cpp) bez DComp zařízení vrátí `nullptr`. [RenderCompositorANGLE::Initialize](../../gfx/webrender_bindings/RenderCompositorANGLE.cpp) při zapnutém DComp vrátí neúspěch. Existující HWND swapchain tedy sám o sobě nezachrání každou konfiguraci. | Opraveno ve zdroji: pod Win10 je DComp/native compositor zakázaný; HW WebRender/ANGLE zůstává povolený podle původních pravidel. |
| W8-05 | Instalátor | [installer.nsi](../../browser/installer/windows/nsis/installer.nsi), [stub.nsh](../../browser/installer/windows/nsis/stub.nsh) a [maintenanceservice_installer.nsi](../../browser/installer/windows/nsis/maintenanceservice_installer.nsi) odmítají OS pod `${AtLeastWin10}`. | Změněno na `AtLeastWin8`, odpovídající x86/x64 text minima a NSIS mocky. Testy zatím nebyly spuštěné. |
| W8-06 | Předkompilovaný NSIS plugin | [InetBgDL.dll](../../other-licenses/nsis/Plugins/InetBgDL.dll) má v reálné PE hlavičce OS i subsystem verzi `10.0`. Ostatní zkontrolované instalační pluginy mají nižší minimum. | Binárka nezměněná; stahovací stub je v `mozconfig.orangefox` výslovně vypnutý. Budoucí stub nadále potřebuje vlastní opravu. |
| W8-07 | Crash reporter | [Dpi::for_window](../../toolkit/crashreporter/client/app/src/ui/windows/dpi.rs) volá `windows_sys::GetDpiForWindow` přímo. Jde o Win10 API a samostatný crash reporter tím přichází o kompatibilitu s 8/8.1. | Opraveno ve zdroji: volitelné GetDpiForWindow, fallback přes GetDpiForMonitor/GDI/96 DPI. |
| W8-08 | Windows 8 DPI | [WindowsDpiInitialization](../../mozglue/misc/WindowsDpiInitialization.cpp) mimo novější Win10 cestu očekává `Shcore!SetProcessDpiAwareness`, dostupné od 8.1. Fallback na `SetProcessDPIAware` pro Windows 8 chybí. Volající v [nsBrowserApp.cpp](../../browser/app/nsBrowserApp.cpp) chybu ignorují. | Doplněné volitelné SetProcessDPIAware pro Windows 8. Bez přímého importu User32 do mozglue. |
| W8-09 | Skeleton UI | [LoadGdi32AndUser32Procedures](../../mozglue/misc/PreXULSkeletonUI.cpp) očekává Win10 DPI funkce `GetDpiForWindow` a `GetSystemMetricsForDpi`. Při absenci vrátí chybu inicializace předběžného okna. | Pod Win10 1607 se volitelné okno vynechá; předchozí inicializace COM a cache thunků zůstávají. |
| W8-10 | MSIX | [AppxManifest.xml.in](../../browser/installer/windows/msix/AppxManifest.xml.in) používá desktopový Win10 MSIX model a minimum `10.0.17763.0`. | Pro 8/8.1 doručovat desktopový NSIS/ZIP. Pouhé snížení `MinVersion` neudělá z tohoto MSIX balíček pro Windows 8. |
| W8-11 | Hlavičky SDK a vendor nastavení | `WINVER`/`_WIN32_WINNT` zůstávají `0x0A00`; [ANGLE konfigurace](../../gfx/angle/moz.build.common) má `NTDDI_WIN10_RS2`, další minimum mají generované Chromium GN definice. Tyto hodnoty zpřístupňují deklarace a mohou vybírat jiné implementace. | Samostatná kontrola. Nejde o PE minimum; nenahradil jsem je hromadně `0602`, protože i dynamicky načítaná nová API potřebují své deklarace. |
| W8-12 | Rust a runtime knihovny | Checkout vyžaduje Rust 1.95.0. Jeho standardní `*-pc-windows-*` targety mají oficiální minimum Win10. To ale samo nedokazuje chybějící API na Win8.1. Také MSVC/UCRT a externí runtime DLL vyžadují vlastní importní audit. | Neověřené finální binární závislosti. Nedowngradovat naslepo Rust ani CRT. |
| W8-13 | Grafické ovladače | [GfxInfo.cpp](../../widget/windows/GfxInfo.cpp) zachovává rozpoznání Windows 8/8.1. Obsahuje ale konkrétní blokaci VP8 HW dekódování na Haswell + 8.1. Existují také obecná pravidla pro staré Intel/NVIDIA GPU a pravidla dodávaná za běhu. | Zachovat cílené blokace. Na cílovém stroji ověřit skutečné GPU ID, ovladač a rozhodovací log `about:support`. |

Podklady Microsoftu: [GetSystemCpuSetInformation](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-getsystemcpusetinformation) vyžaduje Windows 10; [GetDpiForWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getdpiforwindow) Windows 10 1607. [IDCompositionDesktopDevice](https://learn.microsoft.com/en-us/windows/win32/api/dcomp/nn-dcomp-idcompositiondesktopdevice) je dostupné od Windows 8.1.

U DComp je třeba odlišit verzi COM rozhraní, export funkce a skutečnou instalaci OS. Dokumentace [IDCompositionDevice3](https://learn.microsoft.com/en-us/windows/win32/api/dcomp/nn-dcomp-idcompositiondevice3) také uvádí Windows 8.1; proto zde netvrdím, že vše s číslem 3 automaticky vyžaduje Windows 10. Nález W8-03 je konkrétní chybějící kontrola pointeru a chybná cesta fallbacku při jeho absenci. Exporty musí potvrdit cílový probe.

### Co není samo o sobě blokátor

- **ProcessPrng:** Microsoft uvádí minimum Windows 8, DLL `BCryptPrimitives.dll`. Komentář `getrandom` s vyšším minimem není důkaz nepřítomnosti funkce na 8/8.1. V checkoutu ji používá také vlastní generátor náhodných čísel a NSS. Viz [Microsoft ProcessPrng](https://learn.microsoft.com/cs-cz/windows/win32/seccng/processprng).
- `WaitOnAddress` a odpovídající probouzení jsou API Windows 8. Je nutné respektovat API-set/KernelBase vazbu; existence stejně pojmenovaného exportu přímo v Kernel32 není podmínkou dostupnosti kontraktu.
- `GetThreadDescription` v [ProcInfo_win.cpp](../../toolkit/components/processtools/ProcInfo_win.cpp) je načítané dynamicky a použití je podmíněné. Rust 1.95 má pro popisy vláken a `GetTempPath2W` rovněž fallbacky.
- [WindowsMapRemoteView.cpp](../../mozglue/misc/WindowsMapRemoteView.cpp) má alternativu k novému `UnmapViewOfFile2`; interceptor `MMPolicies.h` nejprve zkouší moderní funkce dynamicky.
- V [FenceD3D11.cpp](../../gfx/layers/d3d11/FenceD3D11.cpp) se podpora Device5/fences zjišťuje pomocí `QueryInterface`. Chybějící tato volitelná schopnost není totožná s chybějící základní D3D11 akcelerací.
- [WindowsUIUtils.cpp](../../widget/windows/WindowsUIUtils.cpp) inicializuje moderní Windows App SDK pro Mica teprve po kontrole dostupnosti Mica. Tyto DLL nejsou samy o sobě důkazem povinné závislosti startu na Win11.
- Sandbox má zachované enumy 8/8.1 a řadu kontrol verzí u mitigací. Win32k lockdown je v `nsAppRunner.cpp` omezen na novější Windows. Audit neprokázal, že stačí sandbox vypnout; takovou změnu jsem neprovedl.

## PE 6.2 versus SDK minimum

Změněn je pouze návrat `win32_subsystem_version` z `10.0` na `6.2`. Tím se připraví flags `-SUBSYSTEM:WINDOWS,6.2` a `-SUBSYSTEM:CONSOLE,6.2` a společné linker flags pro DLL.

LLD při nezadaném `/osversion` odvozuje PE OS verzi ze subsystem verze, viz [LLVM COFF Driver.cpp](https://github.com/llvm/llvm-project/blob/main/lld/COFF/Driver.cpp). Syntaxi subsystem verze popisuje [Microsoft /SUBSYSTEM](https://learn.microsoft.com/en-us/cpp/build/reference/subsystem-specify-subsystem).

To neověřuje budoucí výstup a nevztahuje se automaticky na předkompilované soubory nebo na všechny samostatně linkované Rust nástroje. Při prvním povoleném buildu bude potřeba zkontrolovat PE hlavičky i běžné/delayed importy každého dodávaného EXE/DLL. Tento audit nevytvořil nový EXE/DLL a nepozměnil hlavičku existujícího `InetBgDL.dll`.

## Cílový hardware a akcelerace

Požadované minimum: i3-4005U, 4 GB RAM, GeForce 920M, Windows 8.1. Dále musí větev fungovat na Windows 8. Pro tento profil dává smysl ověřovat především x64 sestavení; x86 a běh ve WoW64 jsou samostatná testovací konfigurace.

Intel u [i3-4005U](https://www.intel.com/content/www/us/en/products/sku/75105/intel-core-i34005u-processor-3m-cache-1-70-ghz/specifications.html) uvádí dvě jádra, čtyři vlákna, SSE4.2/AVX2 a integrovanou HD Graphics 4400. Pokud notebook používá hybridní zapojení, je nutné testovat také tento Intel adaptér, nejen NVIDIA. Obecný marketingový údaj o DirectX není příslib konkrétních schopností ovladače na 8.1.

Doporučená cesta pro port:

1. Zachovat **hardwarový WebRender → ANGLE → D3D11**. `DeviceManagerDx` v seznamu feature levels obsahuje i `11_0`, `10_1` a `10_0`, nevyžaduje pouze `11_1`.
2. Pro první test na 8/8.1 používat HWND compositor a zachovat HW WebRender. Zdrojový fallback na DComp Device2 je opravený, ale na 8.x se nyní nespouští.
3. Zachovat `FLIP_SEQUENTIAL` nebo starší HWND swapchain. Existující [CreateSwapChainForHWND](../../gfx/webrender_bindings/RenderCompositorANGLE.cpp) má obě cesty.
4. Nenutit Device5 fences, moderní video overlays, HDR, Mica ani D3D12/WebGPU jako podmínku běžného HW vykreslování. Testovat dostupnost každé schopnosti zvlášť.
5. U videa ověřovat konkrétní kodek a rozlišení. Akcelerace UI/WebGL a HW dekódování videa jsou různé schopnosti. Ze zadaného hardware nelze slíbit akceleraci každého moderního kodeku. Haswell VP8 blokaci zachovat.
6. Na 4 GB RAM měřit celkový private commit, working set, paměť GPU a pagefile při více kartách. Samotný počet procesů ani vypnutí Fission není doložená oprava; neoslaboval jsem izolaci procesů.

Budoucí akceptační test musí na skutečném cílovém stroji doložit start, restart, child/GPU/RDD procesy, `about:support` s hardwarovým WebRenderem a aktivním adaptérem, WebGL 1/2, 1080p H.264, změny DPI, fullscreen, uspání/probuzení a běh s několika kartami. Zaznamenat driver verze a vytížení CPU/GPU. Screenshot ze softwarové/headless cesty není důkaz HW akcelerace.

## DiscardVirtualMemory

### Jak to dělá tento Firefox

Celostromové hledání našlo `DiscardVirtualMemory` pouze v deklaracích `third_party/rust/winapi` a `third_party/rust/windows-sys`, nikoli jako volání v prohlížeči.

- [js::gc::MarkPagesUnusedSoft](../../js/src/gc/Memory.cpp) na Windows používá `VirtualAlloc(..., MEM_RESET, PAGE_READWRITE)`.
- `MarkPagesUnusedHard` ve stejném souboru používá `VirtualFree(..., MEM_DECOMMIT)`. Opětovné použití hard-decommitnutých stránek je spojeno s `MEM_COMMIT`.
- [pages_decommit / pages_commit](../../memory/build/Chunk.cpp) v mozjemalloc rovněž používají decommit/recommit.

Přítomnost nepoužitého bindingu `DiscardVirtualMemory` v Rustu proto sama nevytváří import této funkce do výsledného produktu.

### Windows 8.1 a KernelBase

Microsoft uvádí dostupnost [DiscardVirtualMemory od Windows 8.1 Update](https://learn.microsoft.com/en-us/windows/win32/api/memoryapi/nf-memoryapi-discardvirtualmemory). Původní výzkum exportů uvádí funkci v [KernelBase 6.3 od Windows 8.1 Update](https://www.geoffchappell.com/studies/windows/win32/kernelbase/api/index.htm), zatímco [export z Kernel32 přibyl ve Windows 10](https://www.geoffchappell.com/studies/windows/win32/kernel32/history/names100.htm).

Pro případné použití tedy nestačí přímý `Kernel32!DiscardVirtualMemory` import ani dotaz pouze na Kernel32. Rozumný návrh je jednou dynamicky vyhledat `KernelBase!DiscardVirtualMemory`, při nedostupnosti nebo chybě ponechat stávající `MEM_RESET`. Na Windows 8 ani na neaktualizované 8.1 nesmí být funkce povinná. Dostupnost i skutečné chování konkrétní instalace je ještě třeba změřit.

### Kde by použití dávalo smysl

Pouze jako měřená optimalizace **soft discardu**, například po pečlivém ověření kontraktu `MarkPagesUnusedSoft`. Zachovat page alignment, délku v celých stránkách a `PAGE_READWRITE`; úspěch funkce je `ERROR_SUCCESS`, tedy **0**, nikoli pravdivé BOOL. Obsah po discardu není garantovaně nulový. Tyto podmínky popisuje [Microsoft DiscardVirtualMemory](https://learn.microsoft.com/en-us/windows/win32/api/memoryapi/nf-memoryapi-discardvirtualmemory).

**Nenahrazovat tím hard decommit.** Discard nechává region committed. Na stroji se 4 GB RAM je potřeba odlišit vrácení fyzických stránek a pokles commit charge. Uvolňování commitu řeší [VirtualFree s MEM_DECOMMIT](https://learn.microsoft.com/en-us/windows/win32/api/memoryapi/nf-memoryapi-virtualfree); stávající hard cesta má zůstat. Také nelze očekávat, že nová funkce sama vyřeší celkovou spotřebu paměti prohlížeče.

Do allocatoru ani GC jsem kvůli této rešerši nezasáhl. O zapnutí má rozhodnout porovnání latence, working setu, commitu a zátěže pagefile na cílovém OS, včetně chybové cesty.

## Praktické ověření exportů bez buildu

[probe-windows-exports.ps1](probe-windows-exports.ps1) čte PE exporty systémových DLL přímo ze souborů, vypíše OS, GPU a ovladače. Nic nekompiluje, nepřidává systémové DLL ani nevolá zkoumané funkce.

Na cílových Windows lze spustit:

```powershell
.\orangefox\audit\probe-windows-exports.ps1 -OutputPath .\orangefox\audit\windows81-exports.json
```

Skript ověří mimo jiné `ProcessPrng` v BCryptPrimitives, `DiscardVirtualMemory` zvlášť v KernelBase a Kernel32 a DComp Device2/3. Jeho přítomnostní test není zkouška správnosti funkce ani GPU benchmark.

Čtečka byla při prvním auditu ověřena na vývojovém Windows 11. Lokální soubor `host-exports.json` obsahuje údaje konkrétního stroje a není součástí veřejných zdrojů. Tento výsledek se nesmí vydávat za měření Windows 8.1; pozdější skutečný test shrnuje [veřejný záznam](VALIDATION.md).

## Pořadí dalších změn

1. Odstranit povinný import CPU-set API a ověřit všechny dodávané importy.
2. Opravit DComp Device3/Device2 volbu a ověřit HW renderer na 8.1 i legacy cestu pro 8.
3. Opravit crash reporter, DPI fallback a instalační OS kontroly; pro síťový stub vyřešit také `InetBgDL.dll`.
4. Vybrat a ověřit kompatibilní Rust/CRT/dependency sestavu bez předpokladu, že samotné oficiální minimum nebo komentář je důkazem nefunkčnosti.
5. Provést fyzické testy na zadaném hardware; teprve potom prohlásit podporu. DiscardVirtualMemory řešit samostatně jako volitelnou optimalizaci.
