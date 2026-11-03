# OrangeFox Windows 8/8.1: revize 2

31. 10. 2026. Revize 1 na skutečném notebooku otevřela nastavení a `about:processes`, ale webové stránky i `about:8support` zůstaly bílé. Fotografie správce procesů ukazuje pouze hlavní OrangeFox, bez Web/GPU podprocesů. Textové našeptávání současně fungovalo. Podpora načítání webů a GPU na cílovém OS tím nebyla potvrzená.

## Oprava spouštění

Sandbox bezpodmínečně přidával `PROC_THREAD_ATTRIBUTE_JOB_LIST`. Podle [Microsoftu je tento atribut podporovaný až od Windows 10](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-updateprocthreadattribute). Jde o překážku dostupnosti hodnoty atributu, kterou kontrola importních tabulek neodhalí: funkce `UpdateProcThreadAttribute` na Windows 8 existuje, její novější atribut ale nikoli.

`StartupInformationHelper::HasJobsToAssociate` nyní vybírá startup atribut jen na Windows 10+. Na Windows 8/8.1 `TargetProcess::Create` přiřadí vytvořený, stále pozastavený proces do všech požadovaných jobů přes `AssignProcessToJobObject`, ještě před nastavením impersonačního tokenu a pozdějším obnovením vlákna. Při selhání se proces ukončí a vrátí se `SBOX_ERROR_ASSIGN_PROCESS_TO_JOB_OBJECT` spolu s Win32 chybou. Podobnou starší cestu používal i [upstream Chromium před odstraněním podpory starších Windows](https://chromium.googlesource.com/chromium/src/+/6e36ad2ae3e0c71ccf3a1f55d6c3dda1105655e8%5E%21/).

Pro 8.x se také nevytváří novější KTM component-filter atribut. Dodatečné mitigace kontrolují dostupnost konkrétní politiky: dynamic code od 8.1 a font policy od Windows 10. Podporované mitigace, omezené tokeny, job limity, Fission a GPU zůstávají zapnuté. Sandbox není obcházen globálním přepínačem.

Změny importovaného sandboxu jsou zachycené i v `security/sandbox/chromium-shim/patches/57_restore_windows8_process_startup.patch`, zahrnutém stávajícím globem vendoringu.

## Nativní titulkový pruh

`nsXPLookAndFeel::GetDefaultDrawInTitlebar` na Windows vrací vlastní titulkový pruh až od Windows 10 build 10240. Windows 8 i 8.1 proto ve výchozím automatickém režimu dostanou systémový titulkový pruh a nativní ovládání okna. Změna platí i pro headless výchozí hodnotu, což umožňuje regresní test. Windows 10/11 a ostatní platformy zachovávají své výchozí chování; explicitní uživatelská preference 0/1 zůstává respektovaná.

## Nativní ověření

- Plný inkrementální nativní x64 build prošel. Vestavěný BuildID z běžících podprocesů: `20261031183428`.
- `browser_legacyWindows.js`, `browser_about8Support.js` a existující `browser_content_sandbox_fs.js`: **3 testy, 62 úspěšných assertions, 0 neočekávaných výsledků** v běžném režimu Windows 11.
- Stejná sada s `--setenv __COMPAT_LAYER=WIN8RTM`: **3 testy, 62 úspěšných assertions, 0 neočekávaných výsledků**. Browser zaznamenal verzi `6.2` a potvrdil výchozí nativní titulkový pruh.
- Stejný kompatibilní běh přímo z přenosného balíčku s přibalenými runtime DLL: **62 úspěšných assertions, 0 neočekávaných výsledků**.
- Nový test přes HTTP i HTTPS načetl HTML, spustil skript, dekódoval PNG správné velikosti a ověřil, že obsah běží v jiném procesu než hlavní UI. Test GPU ověřil WebGL 1/2 shadery, pixely a zápis reportu; filesystem test ověřil omezení přístupu sandboxovaného procesu.
- Samostatná manifestovaná Win32 sonda pro `GetVersionExW` potvrdila `10.0.28000` normálně a `6.2.9200` s procesním `WIN8RTM`. Chromium tuto funkci používá pro volbu verze, takže kompatibilní běh vybírá starší cestu přiřazení jobu.
- Vybraný ESLint prošel bez chyb a varování.
- Závěrečný `mach format` bez oprav, `git diff --check` a zpětná kontrola vendoring patche prošly.

Kontrola balíčku: 89 EXE/DLL, 0 chyb inspekce, hlavní EXE/mozglue/XUL mají OS i subsystem 6.2. Porovnání 4 991 pojmenovaných importů přibalených knihoven: 0 chybějících exportů, 0 chybějících CRT DLL. Stejně jako v první revizi zůstává 12 běžných a 6 delayed známých post-8.1 importů ve volitelných DLL Windows App SDK pro cestu Mica/Windows 11. Microsoft runtime DLL jsou nezměněné; jejich původní hlavičky a limity kontroly jsou popsané ve výsledcích první revize.

**Kompatibilní režim na Windows 11 není Windows 8 ani emulace všech chybějících API.** Ověřuje provedení starší větve a chování testu, ale nenahrazuje nový fyzický test. Přesný Win32 kód chyby revize 1 nebyl z notebooku dodaný; zjištěná nepodporovaná cesta odpovídá příznakům a chybějícím podprocesům.

## Předání

Na Ploše je připraven `OrangeFox-Windows81-x64-test-20261031-r2.zip`. Obsahuje celý nativní prohlížeč a stejný doplněný MSVC/UCRT runtime jako první testovací balíček. ZIP je nutné rozbalit do nové složky a spustit `Spustit-test.cmd`. Starší revize se nepřepisuje.

Pokud `about:8support` funguje, spustit test a předat vytvořený JSON z Plochy. Pokud zůstane bílý, po zavření aplikace spustit `Spustit-diagnostiku.cmd`, zopakovat pokus a předat výslednou složku `results`. Spouštěč nemění sandbox/GPU preference ani systémová nastavení.

Lokální logy: `artifacts/build-orangefox-r2-complete.log`, `test-orangefox-r2-normal-final.log`, `test-orangefox-r2-win8-branches.log`, `package-orangefox-r2.log`, `lint-orangefox-r2.log` a závěrečné kontroly balíčku s příponou `r2`.
