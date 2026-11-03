#requires -version 5.0
param(
    [Parameter(Mandatory = $true)][string]$PackageDirectory,
    [Parameter(Mandatory = $true)][string]$InstallerPath,
    [string]$Revision = '20261103-r5',
    [string]$OutputDirectory = (Join-Path $PSScriptRoot '..\artifacts'),
    [string]$SevenZip = "$env:ProgramFiles\7-Zip\7z.exe"
)
$ErrorActionPreference = 'Stop'
if ($Revision -notmatch '^\d{8}-r\d+[a-z]?$') { throw 'Invalid revision' }
$output = (Resolve-Path -LiteralPath $OutputDirectory).Path
$stage = Join-Path $output "windows81-test-$Revision"
$archive = Join-Path $output "OrangeFox-Windows81-x64-test-$Revision.zip"
$installer = Join-Path $output "OrangeFox-Windows81-x64-setup-$Revision.exe"
foreach ($path in @($stage, $archive, $installer)) {
    if (Test-Path -LiteralPath $path) { throw "Use a new revision or output directory: $path" }
}
$payload = (Resolve-Path -LiteralPath $PackageDirectory).Path
foreach ($file in @('orangefox.exe', 'xul.dll', 'mozglue.dll', 'msvcp140.dll', 'msvcp140_1.dll', 'msvcp140_atomic_wait.dll', 'vcruntime140.dll', 'vcruntime140_1.dll', 'ucrtbase.dll', 'uninstall\helper.exe')) {
    if (-not (Test-Path -LiteralPath (Join-Path $payload $file))) { throw "Missing packaged file: $file" }
}
if ((Get-Item -LiteralPath $InstallerPath).VersionInfo.ProductName -ne 'OrangeFox') {
    throw 'Installer identity is not OrangeFox'
}
New-Item -ItemType Directory -Path $stage | Out-Null
Copy-Item -LiteralPath $payload -Destination (Join-Path $stage 'orangefox') -Recurse
$scripts = Join-Path $PSScriptRoot 'windows81'
foreach ($name in @('CTI-ME.txt', 'INTEGRACE-CTI-ME.txt', 'Spustit-test.cmd', 'Spustit-test-HWND.cmd', 'Spustit-test-Device2.cmd', 'Spustit-diagnostiku.cmd', 'Start-HardwareTest.ps1', 'Collect-WindowsIntegration.ps1', 'Zkontrolovat-integraci.cmd')) {
    Copy-Item -LiteralPath (Join-Path $scripts $name) -Destination $stage
}
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'audit\probe-windows-exports.ps1') -Destination $stage
$diagnostics = Join-Path $stage 'Diagnostika'
New-Item -ItemType Directory -Path $diagnostics | Out-Null
foreach ($name in @('ORANGEFOX-01-BETA.md', 'WINDOWS81-INTEGRATION.md', 'DIRECTCOMPOSITION-WINDOWS81.md', 'WINDOWS81-HARDWARE-R3.md')) {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot "audit\$name") -Destination $diagnostics
}
$manifest = foreach ($file in Get-ChildItem -LiteralPath $stage -File -Recurse | Sort-Object FullName) {
    $relative = $file.FullName.Substring($stage.Length + 1).Replace('\', '/')
    (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant() + '  ' + $relative
}
[IO.File]::WriteAllLines((Join-Path $stage 'FILES-SHA256.txt'), $manifest, (New-Object Text.UTF8Encoding $false))
& $SevenZip a -tzip -mx=5 $archive "$stage\*"
if ($LASTEXITCODE -ne 0) { throw 'Archive creation failed' }
Copy-Item -LiteralPath $InstallerPath -Destination $installer
if ((Get-FileHash -LiteralPath $InstallerPath).Hash -ne (Get-FileHash -LiteralPath $installer).Hash) { throw 'Installer copy hash mismatch' }
Write-Output $stage
Write-Output $archive
Write-Output $installer
