# Zdrojové opravy pro Windows 8 / 8.1

31. 10. 2026, nad Firefoxem `a5df22d986d4b626f771b4f8885241941601c35c`, větev `orangefox/rebrand`. Nativní Windows x64 build prošel po uživatelově pokynu ke kompilaci. **Podpora Windows 8.1 ještě čeká na fyzický test.** [Výsledky buildu](BUILD-WINDOWS81-RESULTS.md), [návod pro notebook](../windows81/README.md).

## Připravené změny

| Soubor / funkce | Nové chování |
| --- | --- |
| [windows.configure](../../build/moz.configure/windows.configure), `win32_subsystem_version` | Minimum linkeru 6.2 pro GUI/console/DLL. Nastaveno už při předchozím auditu. |
| [AwakeTimeStamp.cpp](../../mozglue/misc/AwakeTimeStamp.cpp), `Now` | Volitelně načte `QueryUnbiasedInterruptTimePrecise` z KernelBase; na 8.x použije existující `QueryUnbiasedInterruptTime`. Skutečná importní tabulka mozglue už přesnou Win10 funkci nevyžaduje. |
| [mozglue/misc/moz.build](../../mozglue/misc/moz.build) | Místo `mincore` explicitní Kernel32, Version a Synchronization. `WaitOnAddress` zůstává přes API set dostupný od Windows 8. |
| [WinUtils.cpp](../../widget/windows/WinUtils.cpp), `MonitorDPI` | Volitelný `GetDpiForMonitor`; při absenci nebo chybě použije systémové DPI. |
| [screen_capture_utils.cc](../../third_party/libwebrtc/modules/desktop_capture/win/screen_capture_utils.cc) a volající DXGI/WGC | Volitelné Shcore DPI a scale-factor API s DPI fallbackem pro Windows 8; zachování původní cesty na 8.1+. |
| [package-manifest.in](../../browser/installer/package-manifest.in) | Název VisualElements manifestu odpovídá `MOZ_APP_NAME`, takže lze zabalit přejmenované EXE. |
| [WindowsHeterogeneousCpuInfo.cpp](../../hal/windows/WindowsHeterogeneousCpuInfo.cpp), `CreateHeterogeneousCpuInfo` | Volitelné načtení `GetSystemCpuSetInformation`; při absenci vrací `Nothing()` místo povinného importu Win10 API do XUL. |
| [DeviceManagerDx.cpp](../../gfx/thebes/DeviceManagerDx.cpp), `CreateDirectCompositionDeviceLocked` | Kontrola pointeru Device3, při absenci skutečné pokračování na Device2; kontrola výsledného COM pointeru. |
| [gfxConfigManager.cpp](../../gfx/config/gfxConfigManager.cpp), `ConfigureWebRender` | Pod Win10 zakáže DComp/native compositor a zvolí existující D3D11/ANGLE HWND cestu. Nezakazuje hardwarový WebRender ani GPU proces; driver blocklisty zůstávají platné. |
| [WindowsDpiInitialization.cpp](../../mozglue/misc/WindowsDpiInitialization.cpp) | Po chybějícím Shcore API následuje volitelné `SetProcessDPIAware` pro Windows 8. Do mozglue nepřidává přímý import User32. |
| [dpi.rs](../../toolkit/crashreporter/client/app/src/ui/windows/dpi.rs), `Dpi::for_window` | Volitelné `GetDpiForWindow`, potom Windows 8.1 `GetDpiForMonitor`, potom GDI a 96 DPI. Shcore se načítá pouze ze systémového adresáře a zůstává načtené po dobu života pointeru. |
| [PreXULSkeletonUI.cpp](../../mozglue/misc/PreXULSkeletonUI.cpp) | Pod Win10 1607 vynechá volitelné předběžné okno vyžadující nová DPI API. Zachovává předchozí inicializaci COM a cache NTDLL thunků. |
| [installer.nsi](../../browser/installer/windows/nsis/installer.nsi), [stub.nsh](../../browser/installer/windows/nsis/stub.nsh), [maintenanceservice_installer.nsi](../../browser/installer/windows/nsis/maintenanceservice_installer.nsi) | OS brána používá `AtLeastWin8`. Kontroly SSE2 a architektury zůstávají. Text minima pro x86/x64 říká Windows 8; ARM text zůstává Windows 10. |
| [test_stub.nsi](../../browser/installer/windows/nsis/test_stub.nsi) | Mock odpovídá nové OS bráně; pozitivní případ navíc kontroluje, že instalace nebyla odmítnuta kvůli OS. |
| [mozconfig.orangefox](../../mozconfig.orangefox) | Výslovně vypnutý stahovací stub. Jeho předkompilovaný `InetBgDL.dll` s PE minimem 10.0 se nepoužije jako cesta prvního nasazení. |
| [Start-HardwareTest.ps1](../windows81/Start-HardwareTest.ps1) a [probe](probe-windows-exports.ps1) | Inventář, kontrola hlavních binárek, nový profil a měření paměti pro první test; kompatibilní syntaxe PowerShellu 3+, bez kompilace pomocníka. |
| [about8Support.html](../../browser/base/content/about8Support.html) a [About8SupportParent](../../browser/actors/About8SupportParent.sys.mjs) | `about:8support`: shaderový test WebGL 1/2 v obsahovém procesu, ověření pixelů, diagnostika před/po a JSON přímo na systémovou Plochu. Základní report se uloží před testem. |

Microsoft uvádí [GetDpiForWindow od Win10 1607](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getdpiforwindow), [GetDpiForMonitor od Win8.1](https://learn.microsoft.com/en-us/windows/win32/api/shellscalingapi/nf-shellscalingapi-getdpiformonitor) a [ProcessPrng od Win8](https://learn.microsoft.com/cs-cz/windows/win32/seccng/processprng). `ProcessPrng` se nemění.

## Co musí rozhodnout build a cílový test

SDK deklarace `WINVER/_WIN32_WINNT` zůstávají 0x0A00; jsou potřeba také pro deklarace dynamicky načítaných API. Nesnižují se hromadně definice ANGLE/Chromia. Importní audit skutečných výstupů včetně Rust 1.95 je popsán ve výsledcích buildu. Jeho seznam nových API je omezený a nenahrazuje důkaz kompatibility výsledného balíčku na 8.x.

HWA na i3-4005U/4 GB/920M není změřená. Cesta D3D11/ANGLE zůstává povolená podle původních hardwarových pravidel. Funkčnost závisí i na ovladači, aktivním hybridním adaptéru a jeho blocklistu. Sandbox, Fission a cílené blokace videa zůstávají zachované.

MSIX nadále vyžaduje Windows 10; pro první test se používá úplný desktopový ZIP nebo plný NSIS. Předkompilovaný `InetBgDL.dll` nebyl přepsán a případný budoucí stahovací stub potřebuje vlastní opravu a ověření.

`DiscardVirtualMemory` se do alokátoru nepřidává. Dosavadní `MEM_RESET` a hard decommit/recommit zůstávají. Změna správy paměti není potřeba pro první test podpory OS; případný pozdější experiment musí volitelně načítat API a zachovat fallback i rozdíl mezi discardem a snížením commitu.

Původní výstupy kontrol zůstávají lokálně; veřejné výsledky shrnuje [VALIDATION.md](VALIDATION.md). Historický build, formatter, lint a nativní testy jsou v [BUILD-WINDOWS81-RESULTS.md](BUILD-WINDOWS81-RESULTS.md). MozillaBuild je nyní připravený v uživatelském `.mozbuild`; původní chybějící prostředí již kompilaci neblokuje.
