#requires -version 3.0
param([Parameter(Mandatory=$true)][string]$ImportReport, [Parameter(Mandatory=$true)][string]$ResultPath)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'probe-windows-exports.ps1') -FunctionsOnly

$report = Get-Content -LiteralPath $ImportReport -Raw | ConvertFrom-Json
$packageRoot = $report.root
$exports = @{}
$packageFiles = @{}
foreach ($file in $report.files) {
    $packageFiles[[IO.Path]::GetFileName($file.path)] = $file.path
}
$missing = @()
$checked = 0
foreach ($file in $report.files) {
    foreach ($module in $file.imports) {
        if (-not $packageFiles.ContainsKey($module.module)) { continue }
        if (-not $exports.ContainsKey($module.module)) {
            $exports[$module.module] = (Read-PeExportMap (Join-Path $packageRoot $packageFiles[$module.module])).Exports
        }
        foreach ($symbol in $module.symbols) {
            $checked++
            if (-not $exports[$module.module].ContainsKey($symbol)) {
                $missing += [pscustomobject]@{ File=$file.path; Module=$module.module; Symbol=$symbol; Kind=$module.kind }
            }
        }
    }
}
$crtModules = $report.files.imports.module | Where-Object { $_ -match '^(?:msvc|vcruntime|concrt|ucrt|api-ms-win-crt)' } | Sort-Object -Unique
$missingFiles = @($crtModules | Where-Object { -not $packageFiles.ContainsKey($_) })
$result = [pscustomobject]@{
    NamedPackageImportsChecked = $checked
    MissingNamedExports = $missing
    MissingCrtFiles = $missingFiles
    Scope = 'Checks named imports against exports of packaged dependencies. Does not prove system DLL/API-set behavior or follow every forwarded export.'
}
[IO.File]::WriteAllText([IO.Path]::GetFullPath($ResultPath), ($result | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding $false))
Write-Output ('Named local imports checked: '+$checked+'; missing exports: '+$missing.Count+'; missing CRT DLLs: '+$missingFiles.Count)
if ($missing.Count -or $missingFiles.Count) { throw 'Package runtime dependency validation failed; see the result JSON.' }
