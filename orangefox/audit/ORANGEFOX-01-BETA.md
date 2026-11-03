# OrangeFox 0.1 Beta – úpravy rozhraní, R5

Uživatelské rozhraní a instalátor uvádějí **OrangeFox 0.1 Beta**. Gecko,
interní verze aplikace a kompatibilní identita pro web zůstávají **161.0a1 / Firefox 161**.
Tato aktualizace navazuje na opravu instalační kontroly R4a.

## Verze a vzhled

`orangefox.product.version` určuje verzi zobrazenou v dialogu O aplikaci.
Samostatný řádek uvádí verzi Gecka a BuildID. `about:support` rozlišuje verzi
produktu a Gecka; NSIS používá `AppDisplayVersion` pro Windows DisplayVersion
a text ProductVersion. Interní instalační klíče a číselné verze motoru se
nesnižují. SFX přebírá zobrazovanou verzi z brandingových předvoleb.

Orangium je skutečný vestavěný motiv `orangium@orangefox.org`, s vlastní ikonou
a náhledem. Nový profil jej vybírá automaticky; má tmavé schéma pro lišty i obsah.
Stávající výslovně zvolený motiv zůstává uživatelskou volbou. Světlý motiv
nadále funguje s oranžovými akcenty. Nativní ovládání okna pro Windows 8.x
a sjednocená řada karet zůstávají zachované.

## Jazyk Windows

Výchozí `intl.locale.requested` je prázdný řetězec: Gecko použije systémový seznam
jazyků. Původní implementace Windows zjišťuje jazyky přes WinRT
`GlobalizationPreferences`, při neúspěchu přes `GetUserPreferredUILanguages`.
WinRT se nevypíná a jazyk se neodvozuje z User-Agentu.

Distribuční balíček obsahuje **cs a en-US**. Český překlad pochází z oficiálního
[firefox-l10n](https://github.com/mozilla-l10n/firefox-l10n/tree/fd5b5ea72f4fbd51ea5356e8c07dd05c8e5b9fde/cs),
revize `fd5b5ea72f4fbd51ea5356e8c07dd05c8e5b9fde`. Vlastní nové texty jsou v
`orangefox/locales/cs`. Standardní l10n-merge doplňuje chybějící upstream řetězce
anglicky; nejde o záruku překladu všech nových experimentálních částí Firefoxu.
Samotné instalační UI tohoto balíčku zůstává en-US.

Při českém Windows se `cs-CZ` vyjedná na dostupné `cs`. Jiný nedodaný jazyk
má anglický fallback. Explicitní dřívější výběr jazyka má nadále přednost;
aktualizace jej nepřepisuje. Změna jazyka existujícího profilu může vyžadovat restart.

## Store a kodeky

Browserové odkazy na instalaci HEVC/AV1 byly nalezeny v tabulce `about:support`.
`WindowsCodecSupport.getStoreURL` vrací odkaz pouze pro Windows NT 10.0 a novější.
Na 6.2/6.3 místo odkazu vznikne lokalizované vysvětlení, že instalace této
kodekové přípony přes Store není dostupná. Není zde klikací handoff ani pokus
spustit Store. Na Windows 10 se dosavadní odkazy zachovávají.

Jde o ovládací prvky pro získání kodeků vytvořené prohlížečem. Obecné odkazy
uživatele na webu se plošně neblokují. Dostupné dekodéry a akcelerace se nemění.

## Nová karta

OrangeFox používá pro `about:home` a `about:newtab` vlastní lehkou stránku.
Activity Stream feedy se pro tento produkt neinicializují; obsah není jen
skrytý pomocí CSS. Stránka neobsahuje reklamy, AI moduly, zprávy ani doporučení.

- Hledání používá aktuální výchozí vyhledávač přes standardní SearchUIUtils,
  včetně POST předání a odděleného anonymního vyhledávače.
- Dlaždice ukazují nejvýše 16 přímých HTTP/HTTPS záložek z lišty záložek.
  Přidání zástupce vytvoří běžnou záložku; historie ani dodané reklamní weby
  se na dlaždice nepřidávají.
- Tlačítko Pozadí nabízí Orangium, jednoduché pozadí a měděné pozadí.
  Volba přetrvá mezi kartami a spuštěními. Vlastní fotografie se zde zatím nenahrávají.
- Vlevo dole zůstává přesný text
  `OrangeFox Experimental release may contain bugs!` i v českém rozhraní.

Stránka nemá systémový principal. Úzký actor povoluje pouze čtyři pojmenované
operace a ověřuje hlavní dokument `about:home`/`about:newtab`; adresy zástupců
a názvy pozadí kontroluje také rodičovský proces. CSP nedovoluje síťové
stahování obsahu stránky. Vlastní domovská stránka či rozšíření nahrazující
novou kartu mohou nadále použít standardní mechanismus přepsání URL.

## Hlavní změněné soubory

| Oblast | Soubory |
| --- | --- |
| Výchozí předvolby a značka | `browser/branding/orangefox/pref/firefox-branding.js`, `locales/en-US/brand.ftl` |
| Verze a kodeky | `browser/base/content/aboutDialog.js`, `aboutDialog.xhtml`, `toolkit/content/aboutSupport.js`, `aboutSupport.xhtml`, `toolkit/modules/WindowsCodecSupport.sys.mjs` |
| Motiv | `browser/themes/BuiltInThemeConfig.sys.mjs`, `browser/themes/addons/orangium/`, `addons/jar.mn`, `addons/moz.build` |
| Nová karta | `browser/base/content/orangefoxNewTab.*`, `browser/actors/OrangeFoxNewTab*.sys.mjs`, `browser/components/newtab/AboutNewTabRedirector.sys.mjs`, `browser/modules/AboutNewTab.sys.mjs` |
| Registrace prostředků a oprávnění | `browser/base/jar.mn`, `browser/actors/moz.build`, `toolkit/modules/moz.build`, `toolkit/modules/RemotePageAccessManager.sys.mjs` |
| Překlady | `browser/locales/en-US/browser/orangefox.ftl`, `toolkit/locales/en-US/toolkit/about/orangefox.ftl`, `orangefox/locales/cs/`, `orangefox/Prepare-Localization.ps1` |
| Instalátor | `browser/installer/windows/nsis/defines.nsi.in`, `shared.nsh`, `orangefox/brand-installer-sfx.py`, brandingový SFX |
| Regrese | `browser/base/content/test/browser-about/browser_orangefoxBeta.js`, `browser_legacyWindows.js`, `browser.toml` |

## Sestavení a ověření

Na již sestaveném stromu se stejným nativním motorem a BuildID:

```powershell
.\orangefox\Prepare-Localization.ps1
. .\artifacts\orangefox-build-environment.ps1
$env:MOZ_BUILD_DATE = '20261031215443'
$env:MOZ_CHROME_MULTILOCALE = 'en-US cs'
& $orangefoxBash --login -c 'cd /c/src/OrangeFox && python3 mach build faster && python3 mach build chrome-cs && python3 mach package'
```

Při novém čistém sestavení je nejprve nutný běžný nativní build s přípravou
runtime popsanou v auditu R4. Výše uvedená zkratka sama nativní engine nevytváří.
Postup pro lokalizace vychází ze standardních
[Mozilla chrome/multilocale targetů](https://firefox-source-docs.mozilla.org/build/buildsystem/locales.html).

Automatické kontroly pokrývají dialog verze, instalaci motivu, oba barevné
režimy, češtinu, přidání záložky, trvalé pozadí, skutečnou navigaci hledání,
bezpečnost brokera, absenci Store odkazů a HTTP/HTTPS obsah s obrázky.
Samostatný čistý profil bez jazykové uživatelské předvolby na českém hostiteli
potvrdil `cs-CZ → cs`, českou novou kartu a výchozí tmavý Orangium.

NSIS startovací podmínky i izolovaný instalační cyklus mají po 20 PASS.
Hostitelské asociace a připnuté položky testy nemění. Závěrečné logy, snímky,
SHA-256 a výsledky jsou v `artifacts/beta-r5-*` a `artifacts/delivery-beta-r5.json`.

Testovací hostitel je Windows 11, nikoli fyzický Windows 8.1/10.
Číselné vstupy testu Store a instalačních podmínek simulují jednotlivé systémy.
Fyzická instalace, aktualizace starého profilu a běh tohoto balíčku na notebooku
zůstávají k ověření. WebRender, GPU sandbox, DirectComposition a D3D11 HWND
fallback se touto úpravou nevypínají ani nepřepisují.
