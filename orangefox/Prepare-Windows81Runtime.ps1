param(
    [string]$ObjectDirectory = (Join-Path $PSScriptRoot '..\obj-orangefox'),
    [Parameter(Mandatory = $true)][string]$VCRuntimeDirectory,
    [string]$UcrtDirectory = "${env:ProgramFiles(x86)}\Windows Kits\10\Redist\ucrt\DLLs\x64"
)
$ErrorActionPreference = 'Stop'
$destination = Join-Path (Resolve-Path -LiteralPath $ObjectDirectory).Path 'dist\bin'
if (-not (Test-Path -LiteralPath (Join-Path $destination 'orangefox.exe'))) {
    throw 'Build OrangeFox before preparing the runtime.'
}
$runtimeNames = @('msvcp140.dll', 'msvcp140_1.dll', 'msvcp140_atomic_wait.dll', 'vcruntime140.dll', 'vcruntime140_1.dll')
$runtimeFiles = foreach ($name in $runtimeNames) {
    $file = Get-Item -LiteralPath (Join-Path $VCRuntimeDirectory $name)
    $signature = Get-AuthenticodeSignature -LiteralPath $file.FullName
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'Microsoft Corporation') {
        throw "Invalid Microsoft runtime signature: $($file.FullName)"
    }
    $file
}
$ucrtFiles = @(Get-ChildItem -LiteralPath $UcrtDirectory -Filter 'api-ms-win-*.dll')
$ucrtFiles += Get-Item -LiteralPath (Join-Path $UcrtDirectory 'ucrtbase.dll')
if ($ucrtFiles.Count -ne 41) {
    throw "Expected the complete 41-file downlevel x64 UCRT, found $($ucrtFiles.Count)."
}
foreach ($file in @($runtimeFiles) + $ucrtFiles) {
    Copy-Item -LiteralPath $file.FullName -Destination $destination -Force
    $copy = Join-Path $destination $file.Name
    if ((Get-FileHash -LiteralPath $file.FullName).Hash -ne (Get-FileHash -LiteralPath $copy).Hash) {
        throw "Runtime copy hash mismatch: $($file.Name)"
    }
}
Write-Output "Prepared 5 signature-verified MSVC and 41 downlevel UCRT DLLs in $destination"
