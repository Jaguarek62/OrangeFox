# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

param(
    [Parameter(Mandatory = $true)][string]$ObjectDirectory,
    [Parameter(Mandatory = $true)][string]$RuntimePath,
    [Parameter(Mandatory = $true)][string]$UcrtPath,
    [Parameter(Mandatory = $true)][string]$D3DCompilerPath
)

$ErrorActionPreference = 'Stop'
$destination = Join-Path $ObjectDirectory 'dist\bin'
if (-not (Test-Path -LiteralPath (Join-Path $destination 'orangefox.exe'))) {
    throw 'Build the browser before staging its runtime'
}
$sources = @('msvcp140.dll', 'msvcp140_1.dll', 'msvcp140_2.dll',
    'msvcp140_atomic_wait.dll', 'vcruntime140.dll', 'vcruntime140_1.dll') |
    ForEach-Object { Join-Path $RuntimePath $_ }
$sources += Join-Path $UcrtPath 'ucrtbase.dll'
$sources += $D3DCompilerPath
$apiSets = @(Get-ChildItem -LiteralPath $UcrtPath -Filter 'api-ms-win-*.dll')
if (-not $apiSets.Count) { throw 'The SDK downlevel UCRT API sets are missing' }
$sources += $apiSets.FullName
foreach ($source in $sources) {
    if (-not (Test-Path -LiteralPath $source -PathType Leaf)) {
        throw "Missing redistributable: $source"
    }
}
foreach ($source in $sources) {
    Copy-Item -LiteralPath $source -Destination $destination
}
Write-Output "Staged $($sources.Count) redistributable DLLs in $destination"
