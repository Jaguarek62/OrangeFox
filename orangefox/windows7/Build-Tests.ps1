# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

param(
    [Parameter(Mandatory = $true)][string]$BuildRoot,
    [Parameter(Mandatory = $true)][string]$VisualStudioPath,
    [Parameter(Mandatory = $true)][string]$RuntimePath,
    [string]$Toolchain = 'stable'
)

$ErrorActionPreference = 'Stop'
$repository = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$env:CARGO_HOME = Join-Path $BuildRoot 'cargo'
$env:RUSTUP_HOME = Join-Path $BuildRoot 'rustup'
$env:PATH = (Join-Path $env:CARGO_HOME 'bin') + ';' + $env:PATH
$project = Join-Path $BuildRoot 'win7-tests'
$output = Join-Path $project 'bin'
New-Item -ItemType Directory -Force -Path $output | Out-Null
$nativeCommand = Join-Path $project 'build-native.cmd'
@"
@echo off
call "$VisualStudioPath\VC\Auxiliary\Build\vcvars64.bat"
if errorlevel 1 exit /b %errorlevel%
cl /nologo /W4 /WX /O2 /MT /std:c++17 /D_WIN32_WINNT=0x0601 /I"$repository\mozglue\misc" /I"$repository\ipc\mscom" "$PSScriptRoot\Test-Primitives.cpp" /Fo:"$project\primitives.obj" /Fe:"$output\TestWin7.exe" /link /SUBSYSTEM:WINDOWS,6.01 ole32.lib uuid.lib
if errorlevel 1 exit /b %errorlevel%
cl /nologo /W4 /WX /O2 /MD /EHsc /std:c++20 /D_WIN32_WINNT=0x0601 "$PSScriptRoot\Test-Crt.cpp" /Fo:"$project\crt.obj" /Fe:"$output\TestCrtWin7.exe" /link /SUBSYSTEM:WINDOWS,6.01
if errorlevel 1 exit /b %errorlevel%
cl /nologo /W4 /WX /O2 /MT /EHsc /std:c++17 /D_WIN32_WINNT=0x0601 "$PSScriptRoot\Test-D3DCompiler.cpp" /Fo:"$project\d3dcompiler.obj" /Fe:"$output\D3DCompilerTest.exe" /link /SUBSYSTEM:WINDOWS,6.01
"@ | Set-Content -LiteralPath $nativeCommand -Encoding ascii
& $env:ComSpec /d /c "`"$nativeCommand`""
if ($LASTEXITCODE) { throw 'Building the native primitives test failed' }
foreach ($dll in 'msvcp140.dll', 'msvcp140_1.dll', 'msvcp140_2.dll', 'msvcp140_atomic_wait.dll', 'vcruntime140.dll', 'vcruntime140_1.dll') {
    Copy-Item -LiteralPath (Join-Path $RuntimePath $dll) -Destination $output
}
& rustup run $Toolchain rustc --edition=2021 --target x86_64-win7-windows-msvc `
    -C opt-level=2 (Join-Path $PSScriptRoot 'Test-RustStd.rs') `
    -o (Join-Path $output 'RustStdTest.exe')
if ($LASTEXITCODE) { throw 'Building the Rust standard-library test failed' }
$rustRepository = $repository.Replace('\', '/')
$rustTest = (Join-Path $PSScriptRoot 'Test-RustBindings.rs').Replace('\', '/')
@"
[package]
name = "orangefox-win7-bindings-test"
version = "0.1.0"
edition = "2021"

[[bin]]
name = "RustBindingsTest"
path = "$rustTest"

[dependencies]
windows-core = { path = "$rustRepository/third_party/rust/windows-core" }
windows-sys = { path = "$rustRepository/third_party/rust/windows-sys", features = ["Win32_Foundation", "Win32_System_Com", "Win32_System_IO", "Win32_System_Threading", "Win32_System_Pipes", "Win32_Storage_FileSystem", "Win32_Security"] }

[workspace]
"@ | Set-Content -LiteralPath (Join-Path $project 'Cargo.toml') -Encoding ascii
$cargoConfig = Join-Path $project 'vendor.toml'
@"
[source.crates-io]
replace-with = "vendored-sources"
[source.vendored-sources]
directory = "$rustRepository/third_party/rust"
"@ | Set-Content -LiteralPath $cargoConfig -Encoding ascii
Push-Location -LiteralPath $project
try {
    & cargo "+$Toolchain" --config $cargoConfig build --release --offline `
        --target x86_64-win7-windows-msvc
    if ($LASTEXITCODE) { throw 'Building the COM and overlapped I/O test failed' }
} finally {
    Pop-Location
}
Copy-Item -LiteralPath (Join-Path $project 'target\x86_64-win7-windows-msvc\release\RustBindingsTest.exe') `
    -Destination $output
Write-Output "Copy the test folder to Windows 7 and run TestWin7.exe, TestCrtWin7.exe and RustBindingsTest.exe: $output"
