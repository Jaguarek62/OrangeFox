# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

param(
    [Parameter(Mandatory = $true)][string]$BuildRoot,
    [Parameter(Mandatory = $true)][string]$VisualCppPath,
    [Parameter(Mandatory = $true)][string]$WindowsSdkPath,
    [string]$MozillaBuildPath = 'C:\mozilla-build',
    [int]$Jobs = 6,
    [string[]]$Targets = @(),
    [switch]$PackageOnly,
    [switch]$ConfigureOnly,
    [switch]$FormatOnly
)

$ErrorActionPreference = 'Stop'
$repository = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$env:MOZCONFIG = Join-Path $repository 'mozconfig.orangefox-win7'
$env:MOZBUILD_STATE_PATH = Join-Path $BuildRoot 'mozbuild-state'
$env:CARGO_HOME = Join-Path $BuildRoot 'cargo'
$env:RUSTUP_HOME = Join-Path $BuildRoot 'rustup'
$env:MOZILLABUILD = $MozillaBuildPath
$env:VC_PATH = (Resolve-Path -LiteralPath $VisualCppPath).Path
$env:WINDOWSSDKDIR = (Resolve-Path -LiteralPath $WindowsSdkPath).Path
$env:PATH = (Join-Path $env:CARGO_HOME 'bin') + ';' + $env:PATH
$env:PYTHONUNBUFFERED = '1'
$env:MACH_HIDE_DEV_DRIVE_SUGGESTION = '1'
$python = Join-Path $MozillaBuildPath 'python3\python.exe'
if (!$FormatOnly) {
    $env:MOZ_WINDOWS_RS_DIR = & (Join-Path $PSScriptRoot 'Prepare-WindowsRust.ps1') -BuildRoot $BuildRoot
}
Push-Location -LiteralPath $repository
try {
    if ($FormatOnly) {
        & $python mach format
    } elseif ($PackageOnly) {
        & $python mach package
    } elseif ($ConfigureOnly) {
        & $python mach configure
    } else {
        & $python mach build "-j$Jobs" @Targets
    }
    if ($LASTEXITCODE) {
        throw "Mach exited with code $LASTEXITCODE"
    }
} finally {
    Pop-Location
}
