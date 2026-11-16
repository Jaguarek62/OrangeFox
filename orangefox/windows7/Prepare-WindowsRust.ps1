# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

param(
    [Parameter(Mandatory = $true)][string]$BuildRoot
)

$ErrorActionPreference = 'Stop'
$source = Join-Path $BuildRoot 'mozbuild-state\windows-rs'
$relativeBindings = 'src\Windows\Win32\System\Com\mod.rs'
$sourceBindings = Join-Path $source $relativeBindings
$hash = (Get-FileHash -LiteralPath $sourceBindings -Algorithm SHA256).Hash
$destination = Join-Path $BuildRoot ('windows-rs-win7-' + $hash.Substring(0, 16))
$bindings = Join-Path $destination $relativeBindings
$marker = Join-Path $destination '.orangefox-win7-prepared'
if (!(Test-Path -LiteralPath $marker)) {
    if (Test-Path -LiteralPath $destination) {
        throw "Incomplete windows-rs preparation exists: $destination"
    }
    Copy-Item -LiteralPath $source -Destination $destination -Recurse
    $text = [IO.File]::ReadAllText($bindings)
    foreach ($function in @('CoCreateFreeThreadedMarshaler', 'CoTaskMemAlloc', 'CoTaskMemFree')) {
        $before = '"combase.dll" "system" fn ' + $function + '('
        $after = '"ole32.dll" "system" fn ' + $function + '('
        if (!$text.Contains($before)) {
            throw "Expected windows-rs binding not found: $function"
        }
        $text = $text.Replace($before, $after)
    }
    [IO.File]::WriteAllText($bindings, $text, [Text.UTF8Encoding]::new($false))
    [IO.File]::WriteAllText($marker, $hash)
}
Write-Output $destination
