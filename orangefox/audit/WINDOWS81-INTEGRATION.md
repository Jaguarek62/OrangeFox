# OrangeFox: integrace Windows 8/8.1, revize 4

Instalátor je následně opraven v [R4a](INSTALLER-WINDOWS81-R4A.md): původně
zůstala ve sdílené startovací funkci druhá kontrola vyžadující Windows 10.
Startovací kontroly nyní používají stejné minimum a mají samostatný regresní test.

Audit a opravy z 31. 10. 2026. Samostatná identita OrangeFoxu zahrnuje instalátor,
registrace, odkazy i obnovení po opakované instalaci. Windows 8.1 WinRT zůstává
součástí aplikace; dostupnost konkrétních rozhraní se posuzuje samostatně.
Grafická cesta z [ověřeného R3 na notebooku](VALIDATION.md) se nemění.

## Historický základ

Byla porovnána poslední větev Firefox ESR 115 podporující Windows 7/8:

- [C++ Shell implementace a lokalizovaný příkaz 5386](https://searchfox.org/mozilla-esr115/rev/c40377927483f7a46ae170971bec0fe220c50bd1/browser/components/shell/nsWindowsShellService.cpp#67).
- [NSIS: Windows 7/8 používá InvokeShellVerb](https://searchfox.org/mozilla-esr115/rev/c40377927483f7a46ae170971bec0fe220c50bd1/browser/installer/windows/nsis/shared.nsh#1373).

Obnovená cesta pro 8.x používá Explorer/Shell automation a lokalizovaný systémový
příkaz. Nevyžaduje Windows 10 TaskbarManager ani novější IPinnedList3. Zjištění
existujících pinů používá skutečné zástupce, jejich target a AUMID. Původní závislost
na WinRT UserDataPaths z Windows 10 byla nahrazena SHGetKnownFolderPath pro Roaming
AppData. Jiné WinRT funkce tato změna nevypíná.

Připínání respektuje NoPinningToTaskbar a TaskbarNoPinnedList v HKCU i HKLM.
Instalátor používá svou volbu připnutí; runtime cestu vyvolává uživatelská akce.
Odpojení používá odpovídající starší Shell příkaz 5387. Nedostupný příkaz vrací
chybu; nepřepisuje se databáze pinů. Chování skutečného Exploreru na 8.1 je nutné
ověřit ručně, zejména pod různými zásadami a úrovněmi oprávnění.

## Vlastní identita

| Oblast | OrangeFox |
| --- | --- |
| Program a výchozí adresář | orangefox.exe; Program Files\\OrangeFox |
| Zobrazený název a vydavatel | OrangeFox |
| StartMenuInternet / RegisteredApplications | OrangeFox-<install hash> |
| ProgID | OrangeFoxHTML-<hash>, OrangeFoxURL-<hash>, OrangeFoxPDF-<hash> |
| Capabilities | Vlastní FileAssociations a URLAssociations pod OrangeFox-<hash> |
| Ikony a příkazy | Vlastní orangefox.exe a příslušné OrangeFox resource indexy |
| TaskBarIDs | Software\\Mozilla\\OrangeFox\\TaskBarIDs |
| AUMID | Stabilní hash vlastní instalační cesty, shodný pro proces a zástupce |
| Jump Lists | Stávající Windows 7 Shell mechanismus se stejným vlastním AUMID |
| Reinstall marker | Software\\Mozilla\\OrangeFox; vlastní update channel |
| Native Messaging / Managed Storage / PKCS#11 manifesty | Vlastní Software\\OrangeFox, bez přebírání registrací Firefoxu |
| Volitelný bridge pro Chrome | org.orangefox.orangefox_bridge_nmh s vlastním kanálovým suffixem; AppData\\OrangeFox\\OrangeFox |
| Instalační EXE | OrangeFox metadata a ikona také v samorozbalovacím 7z modulu |

Jmenný prostor Software\\Mozilla není registrace Firefoxu: OrangeFox má vlastní
podklíče. Instalační hash zůstává stejný při opravě ve stejné cestě a odlišuje
souběžné instalace v jiných cestách. Identita Firefoxu se nemigruje. Adresář
obsahující firefox.exe instalátor před úklidem odmítne, včetně tiché instalace.
Původní licenční údaje, názvy rozhraní a bezpečnostní capability SID Gecko zůstávají;
jejich přejmenování by nesouviselo s uživatelskou identitou aplikace.

Volitelný bridge už nezapisuje do AppData\\Mozilla\\Firefox ani pod host ID Firefoxu.
Jeho vlastní registrační klíč nese OrangeFoxInstallDirectory. Odinstalace odstraní
jen klíč s odpovídající instalační cestou; host jiné instalace nebo Firefoxu zachová.
Manifest v uživatelských datech zůstává jako ostatní zachovaná profilová data.
Externí dodavatelé native hostů či managed storage musí registrovat OrangeFox
samostatně; registrace určené jen pro Firefox se automaticky nepřebírají.

## Výchozí aplikace a asociace

Windows 8/8.1 používá IApplicationAssociationRegistrationUI::LaunchAdvancedAssociationUI
s vlastním názvem RegisteredApplications. Při chybě následuje nativní Control Panel.
Registrace helper.exe připraví vlastní Capabilities a OpenWithProgids; volbu
prohlížeče, HTML a PDF provádí uživatel v systémovém rozhraní. Otevření dialogu není
důkazem, že uživatel potvrdil změnu.

Na 8.x jsou zablokovány konkrétní cesty pro novější UserChoice agent/picker.
Neprovádí se zápis ani mazání UserChoice, výpočet jeho hashe ani přebírání
výchozích příkazů http/https/mailto a výchozích hodnot cizích souborových tříd.
Registrace Open With zůstává dostupná i bez změny výchozí aplikace.
Novější chování na Windows 10/11 zůstává v samostatných větvích.

Podklady: [Default Programs](https://learn.microsoft.com/en-us/windows/win32/shell/default-programs),
[LaunchAdvancedAssociationUI](https://learn.microsoft.com/en-us/windows/win32/api/shobjidl/nf-shobjidl-iapplicationassociationregistrationui-launchadvancedassociationui),
[model asociací Windows 8](https://learn.microsoft.com/en-us/windows/compatibility/file-type-and-protocol-associations-model),
[AppUserModelID](https://learn.microsoft.com/en-us/windows/win32/shell/appids).

## WinRT: jednotlivá rozhraní

| Funkce | Původní API / chování | Novější rozšíření |
| --- | --- | --- |
| Notifikace | ToastNotificationManager a původní ToastText03/04 nebo ToastImageAndText03/04; Activated/Dismissed/Failed | ToastGeneric, action schema, image placement, reminder scenario pouze novější Windows; IToastNotification2 je volitelné |
| Identita desktopových toastů na 8.x | AUMID procesu a instalovaného Start Menu zástupce | Nepoužívá se novější COM toast registrace místo původního AUMID |
| Systémové barvy | Původní IUISettings::UIElementColor zůstává | Novější rozhraní jsou zjišťována samostatně |
| Sdílení | RoGetActivationFactory, IDataTransferManagerInterop, GetForWindow/ShowShareUIForWindow; konkrétní HRESULT rozhoduje | IDataPackage2::SetWebLink, při nedostupnosti základní IDataPackage::SetUri; IDataPackage3 není podmínkou předání dat |
| Dokončení sdílení | Při chybějícím IDataPackage3 se promise dokončí při předání dat jako v dosavadním výchozím režimu | ShareCompleted je z Windows 10 Creators Update; ShareCanceled zůstává volitelné |
| Taskbar | Kompatibilní Windows Shell | Moderní TaskbarManager se na 8.x nepoužívá |
| Uživatelské složky pinů | SHGetKnownFolderPath | UserDataPaths je až Windows 10 build 16299 |
| Soubory / dialogy | Stávající nativní IFileDialog; žádná potřeba plošného přepisu do WinRT | Nová Win10/11 rozhraní nezakládají podporu na 8.1 |

Samotná přítomnost WinRT třídy nedokazuje desktopové oprávnění či funkčnost Share UI
v daném systému. Zachována je aktivace a kontrola výsledku konkrétní operace.
Doručení toastu na 8.1 vyžaduje nainstalovaný Programs zástupce se shodným AUMID;
samotná portable složka tuto podmínku nesplňuje. Při zamítnutí oprávnění nebo
nedostupné systémové službě se neslibuje úspěšné doručení.

Podklady: [původní Windows 8 desktop toast](https://learn.microsoft.com/en-us/windows/win32/shell/quickstart-sending-desktop-toast),
[UserDataPaths](https://learn.microsoft.com/en-us/uwp/api/windows.storage.userdatapaths),
[ShareCompleted](https://learn.microsoft.com/en-us/uwp/api/windows.applicationmodel.datatransfer.datapackage.sharecompleted),
[IDataTransferManagerInterop](https://learn.microsoft.com/en-us/windows/win32/api/shobjidl_core/nn-shobjidl_core-idatatransfermanagerinterop).

## Instalace, oprava a odinstalace

Opakovaná registrace obnovuje pouze vlastní ProgID, příkazy, ikony a Capabilities.
Při odinstalaci se používají původní kontroly cílové instalační cesty; cizí instalace
ani Firefox se nesmějí uklízet. Příznak Migrated zabraňuje opětovnému automatickému
připnutí při běžné aktualizaci poté, co uživatel aplikaci odepnul. Nová explicitní
volba připnutí při opakované instalaci je samostatná uživatelská akce.

Automatický aktualizátor je v tomto buildu vypnutý. Ověřována je tedy oprava a
ruční instalace nové verze do stejné vlastní cesty; síťová aktualizace, podpis a
rollback aktualizační služby nejsou tímto testem potvrzeny. Win10 default-agent
plánovaná úloha se na 8.x při instalaci nevytváří. Jména případných agent úloh
jsou odvozena od vlastního výrobce a display name, nikoli od Firefoxu.

`orangefox/Prepare-Windows81Runtime.ps1` před `mach package` přidává app-local
MSVC a downlevel UCRT do dist/bin, aby je obsahoval i offline instalátor.
`orangefox/brand-installer-sfx.py` reprodukuje OrangeFox variantu 7z SFX
z původního modulu a existující OrangeFox ICO; nemění cizí instalované soubory.

## Ověření a meze

`orangefox/tests/test-windows-integration.py` kompiluje fixture ze skutečného
vygenerovaného helper NSIS a volá skutečné registrační a čisticí makro. HKCU,
HKLM a HKCR jsou pouze v procesu přesměrovány přes RegOverridePredefKey do vlastní
dočasné testovací větve. Fixture projde první registraci, opakování, opravu příkazu,
druhou instalaci, oddělenou registraci všech uživatelů a odinstalaci první.
Kontroluje cizí ikonu/registraci/shim, UserChoice, původní výchozí HTML třídu
i skutečnou NSIS kontrolu odmítnutí adresáře Firefoxu a selektivní úklid bridge
hostů. Výsledek: **20 PASS, 0 FAIL**;
testovací větev je po úspěšném běhu odstraněna.

To nenahrazuje plnou instalaci pod skutečným Windows 8.1: UAC, Explorer cache,
skutečné piny, doručování notifikací, volba v Default Programs a Jump Lists
vyžadují ruční test. Vývojový počítač používá Windows 11. Režim kompatibility
neodstraňuje novější COM rozhraní ani negarantuje simulaci všech version checks.
XML původních toastů se proto samostatně testuje explicitní volbou v existujícím
testovacím serializačním API; tato volba nemění runtime doručování notifikací.

Automatické ověření výchozích aplikací a dočasných zástupců: **139 subtestů,
5 browser testů, 0 chyb**. Xpcshell prošel čtyřmi testy pro oba formáty toast XML,
native manifesty a bridge; jedna duplicitní Android varianta byla očekávaně
přeskočena. Opravena byla i vazba testovacího runneru: build pojmenovaný orangefox
musí nadále respektovat existující firefox-appdir v manifestech. Původní pád
browser-module testu byl způsoben chybějícím resource mappingem v runneru;
po opravě stejný test prošel včetně 15 subtestů a vlastní cesty/identifikátoru.

Read-only `Collect-WindowsIntegration.ps1` uloží na Plochu registrace obou produktů,
skutečné UserChoice ProgID, cíle/ikony/AUMID zástupců a proběhne původní WinRT
template/color probe. Nic nepřipíná, nemění defaulty a nezobrazuje notifikace.
S `-BaselineReport` porovná registrace Firefoxu s předchozím snímkem.
Podrobný postup na notebooku: [test integrace](../windows81/INTEGRACE-CTI-ME.txt).
