# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

param(
    [Parameter(Mandatory = $true)][string]$BuildRoot,
    [Parameter(Mandatory = $true)][string]$CargoHome,
    [Parameter(Mandatory = $true)][string]$RustupHome,
    [string]$Toolchain = 'stable'
)

$ErrorActionPreference = 'Stop'
$env:CARGO_HOME = $CargoHome
$env:RUSTUP_HOME = $RustupHome
$env:RUSTC_BOOTSTRAP = '1'
$env:PATH = (Join-Path $CargoHome 'bin') + ';' + $env:PATH
$target = 'x86_64-win7-windows-msvc'
$project = Join-Path $BuildRoot 'rust-win7-std'
New-Item -ItemType Directory -Force -Path (Join-Path $project 'src') | Out-Null
@'
[package]
name = "orangefox-win7-std"
version = "0.1.0"
edition = "2021"

[lib]
crate-type = ["staticlib"]

[profile.release]
panic = "unwind"
'@ | Set-Content -LiteralPath (Join-Path $project 'Cargo.toml') -Encoding ascii
'pub fn clock() -> std::time::SystemTime { std::time::SystemTime::now() }' |
    Set-Content -LiteralPath (Join-Path $project 'src\lib.rs') -Encoding ascii
& rustup component add rust-src --toolchain $Toolchain
if ($LASTEXITCODE) { throw 'Installing rust-src failed' }
& cargo "+$Toolchain" build --release --manifest-path (Join-Path $project 'Cargo.toml') `
    --target $target '-Zbuild-std=std,panic_abort'
if ($LASTEXITCODE) { throw 'Building the Windows 7 Rust standard library failed' }
$sysroot = (& rustup run $Toolchain rustc --print sysroot).Trim()
if ($LASTEXITCODE) { throw 'Cannot locate the Rust sysroot' }
$destination = Join-Path $sysroot "lib\rustlib\$target\lib"
New-Item -ItemType Directory -Force -Path $destination | Out-Null
Get-ChildItem -LiteralPath (Join-Path $project "target\$target\release\deps") -Filter '*.rlib' |
    Copy-Item -Destination $destination
$panicAbort = Join-Path $project 'libpanic_abort.rlib'
& rustup run $Toolchain rustc --crate-name panic_abort --edition=2024 --crate-type rlib `
    --target $target -C panic=abort -C opt-level=3 -C embed-bitcode=no `
    (Join-Path $sysroot 'lib\rustlib\src\rust\library\panic_abort\src\lib.rs') `
    -o $panicAbort
if ($LASTEXITCODE) { throw 'Building the abort panic runtime failed' }
Get-ChildItem -LiteralPath $destination -Filter 'libpanic_abort*.rlib' |
    Remove-Item
Copy-Item -LiteralPath $panicAbort -Destination $destination
& rustup run $Toolchain rustc --crate-type staticlib --target $target `
    (Join-Path $project 'src\lib.rs') -o (Join-Path $project 'configure-check.lib')
if ($LASTEXITCODE) { throw 'The installed Win7 standard library failed its compile check' }
& rustup run $Toolchain rustc --crate-type staticlib --target $target -C panic=abort `
    (Join-Path $project 'src\lib.rs') -o (Join-Path $project 'configure-abort-check.lib')
if ($LASTEXITCODE) { throw 'The installed Win7 abort runtime failed its compile check' }
Write-Output "Windows 7 Rust standard library installed: $destination"
