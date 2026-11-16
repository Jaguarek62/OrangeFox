# Diagnostika Windows

Podporované konfigurace uvádí [hlavní README](../../README.md#windows-support).

## Prohlížeč a grafika

Rozbalte celý přenosný balíček do zapisovatelné složky a spusťte
`Spustit-test.cmd`. Vytvoří oddělený profil a otevře `about:8support`.

Stiskněte **Run GPU test and save to Desktop** a ponechte okno i kartu viditelné.
Stránka uloží JSON s výsledky WebGL 1/2, aktivním adaptérem a grafickou diagnostikou.
Pro porovnání prezentace lze použít `Spustit-test-HWND.cmd` nebo
`Spustit-test-Device2.cmd`; každý má vlastní profil.

Při potížích se spuštěním použijte `Spustit-diagnostiku.cmd`.

## Systém a paměť

Ve Windows PowerShellu:

```powershell
.\Start-HardwareTest.ps1 -ApplicationDirectory D:\OrangeFox -MonitorSeconds 600
```

Skript ukládá inventář, informace o binárkách a průběh spotřeby paměti do `results`.
Pro registrace a zástupce použijte `Zkontrolovat-integraci.cmd` a
[návod k integraci](INTEGRACE-CTI-ME.txt).

Před přiložením JSONu k hlášení chyby zkontrolujte jeho obsah. Sběrné skripty
nic automaticky neodesílají.
