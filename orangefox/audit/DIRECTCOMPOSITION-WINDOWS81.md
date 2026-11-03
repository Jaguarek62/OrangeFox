# DirectComposition na Windows 8/8.1

Revize 3, 31. 10. 2026. Zpráva z notebooku pro revizi 2 má
`FEATURE_FAILURE_DCOMP_LEGACY_WINDOWS`. Příčinou byla naše plošná podmínka
Windows < 10 v konfiguraci WebRenderu. Nerozlišovala dostupnost COM rozhraní
ani schopnosti adaptéru. Tento důvod tedy **nedokládá omezení GPU**.
Revize 3 tuto podmínku odstraňuje; běžné blokace konkrétních ovladačů zůstávají.

## Co aktuální compositor vyžaduje

| Operace nebo rozhraní | Použití a rozhodnutí |
| --- | --- |
| Export `DCompositionCreateDevice3` | Volitelná novější továrna. Pokud není dostupná nebo selže, zkusí se Device2. |
| `DCompositionCreateDevice2` → `IDCompositionDesktopDevice`, QI `IDCompositionDevice2` | Základ cesty pro Windows 8.1; kontroluje se HRESULT i výsledný objekt. Chybějící export či rozhraní vede na hardwarový HWND compositor. |
| `CreateTargetForHwnd`, `CreateVisual` → `IDCompositionVisual2`, `SetRoot`, `SetBitmapInterpolationMode`, `Commit` | Povinné operace při inicializaci; při selhání se zaznamená konkrétní operace a HRESULT a použije se HWND. |
| `CreateSurface(R8G8B8A8_UNORM)`, rectangle clip, `BeginDraw(ID3D11Texture2D)`, ANGLE pbuffer interop, `EndDraw` | Skutečná inicializační zkouška podpory ploch pro vrstvený compositor na daném zařízení. Při neúspěchu lze stále použít základní DirectComposition swapchain. |
| `IDXGIFactory2::CreateSwapChainForComposition`, `IDXGISwapChain1`, `AddVisual`, `SetContent` | Základní DirectComposition prezentace, používá stávající `FLIP_SEQUENTIAL`, nikoli `FLIP_DISCARD`. Selhání vytvoření či připojení swapchainu zachová D3D11 HWND cestu. |
| `IDCompositionDevice3` pro barevné filtry externích ploch | Volitelné, kontrolované přes QI; jeho absence neblokuje běžné vykreslování. |
| `IDCompositionDevice4`, `CheckCompositionTextureSupport`, případně Device5 | Volitelné novější sdílení kompozičních textur. Bez podpory se používají starší composition swapchainy / `IDCompositionSurface` podle zvolené vrstvy; nejde o důvod vypnout celý DirectComposition. |
| `ID3D11VideoDevice/Context`, `IDXGIOutput3/4`, novější swapchain pro video/HDR | Samostatné kontroly volitelných video overlayů; jejich nepřítomnost neprokazuje nepodporovaný základní compositor. |

[Device2 factory](https://learn.microsoft.com/en-us/windows/win32/api/dcomp/nf-dcomp-dcompositioncreatedevice2)
a [Visual2](https://learn.microsoft.com/en-us/windows/win32/api/dcomp/nn-dcomp-idcompositionvisual2)
jsou dokumentované od Windows 8.1. Dostupnost na konkrétním systému se přesto
ověřuje za běhu. [Composition swapchain](https://learn.microsoft.com/en-us/windows/win32/api/dxgi1_2/nf-dxgi1_2-idxgifactory2-createswapchainforcomposition)
používá flip sequential a stretch scaling. Samotná existence `dcomp.dll`
není dostatečný test. Základní DComp v původních Windows 8 nemá požadovanou
Device2 factory; zde zůstává hardwarový D3D11 HWND compositor, pokud se
požadovaná rozhraní skutečně nepodaří získat.

## Provedené změny a diagnostika

Změny jsou v `DeviceManagerDx`, `DCLayerTree` a `RenderCompositorANGLE`.
Neúspěšná inicializace DirectComposition už sama neukončí vytvoření ANGLE
compositoru. Rozpracovaný kompoziční strom se odpojí a použije se existující
HWND swapchain na stejném hardwarovém D3D11 zařízení. Stejná možnost zůstává
při neúspěšném obnovení základního kompozičního swapchainu.

WebRender, obsahové procesy i GPU sandbox zůstávají zapnuté. Produkt nemá
novou preferenci pro vynucení podpory GPU. Testovací preference
`gfx.webrender.dcomp-win.force-device2` vybere starší továrnu a vynechá novější
Device3 filtry / Device4 textury, aby se tato větev dala ověřit i na novém OS.
Neodstraňuje ostatní nová rozhraní z hostitelského systému a není emulátorem 8.1.

`about:8support` ukládá `graphicsBefore/After.directComposition`: požadovanou
preferenci, režim Device2 a diagnostické záznamy `OrangeFox DComp:` / `OrangeFox
presentation:`. Ty rozlišují chybějící DLL/export/COM rozhraní, selhání konkrétní
metody, nepodporované novější kompoziční textury a zvolenou HWND prezentaci.
Záznam `native surface EndDraw succeeded` dokládá použití skutečné kompoziční
plochy a `native swapchain Present succeeded` prezentaci vrstveného swapchainu;
samotné `native surfaces=true` dokládá pouze úspěšný inicializační probe.
Seznam pochází z grafického logu procesu a může zahrnovat více oken; není to
stavový údaj přiřazený jedné konkrétní kartě.

## Detekce systému a hranice výsledků

Revize 2 neměla v přejmenovaném `orangefox.exe` vložený aplikační manifest:
automatické hledání očekávalo soubor `orangefox.exe.manifest`, zatímco zdroj
zůstal pojmenovaný `firefox.exe.manifest`. Revize 3 jej vloží výslovně jako
resource 1; v hotové EXE jsou ověřené deklarace Windows 8 i 8.1.

JSON nově odděluje verzi hlášenou kompatibilními API od verze načteného
`ntdll.dll`, získané přímo z PE resource. Proto lze odlišit skutečný NT 6.2/6.3
od compatibility shimu. HTTP User-Agent a `navigator.oscpu` používají skutečnou
NT verzi; explicitní ochrany proti fingerprintingu nejsou tímto odstraněny.

Z reportu R2 je potvrzen hardwarový WebRender a oba WebGL testy na Intelu
HD Graphics Family, zařízení `0x0a16`, ovladač `10.18.14.5180`, přibližně
50.65 / 59.80 FPS. NVIDIA 920M je evidovaná jako druhý adaptér; její aktivní
vykreslování tento report nepotvrzuje. Chybějící DirectComposition nelze
z tohoto reportu připsat Intelu ani NVIDII. Verze OS 6.2 v tomto starším
reportu také nerozlišuje Windows 8 od chybného hlášení na Windows 8.1.

Lokální nativní testy proběhly na Windows 11 a RTX 4070 SUPER. Následný
[skutečný report R3](VALIDATION.md) již potvrdil automatickou továrnu
Device2 a prezentaci nativního swapchainu na Windows 8.1 / Intel. Device3
factory export chybí, QI na Device4 vrací E_NOINTERFACE a novější composition
textures se nepoužívají. Základní nativní cesta přesto funguje. NVIDIA a Windows 8
vyžadují samostatné ověření. Funkční R2 ZIP i HWND fallback zůstávají zachované.
