# Windows 7 SP1 x64 development

Work in progress on the `vista-7` branch.

Use a modern Windows host, a checkout path without spaces, MozillaBuild,
Rust 1.99.1, MSVC 14.44.35207 and Windows SDK 10.0.28000.0.
Build the isolated Windows 7 Rust standard library before building Gecko:

```powershell
$buildRoot = 'C:\OrangeFoxWin7\work'
$env:MOZBUILD_STATE_PATH = "$buildRoot\mozbuild-state"
$env:CARGO_HOME = "$buildRoot\cargo"
$env:RUSTUP_HOME = "$buildRoot\rustup"
$env:MOZILLABUILD = 'C:\mozilla-build'
& C:\mozilla-build\python3\python.exe mach bootstrap

.\orangefox\windows7\Build-RustStd.ps1 `
  -BuildRoot $buildRoot `
  -CargoHome $env:CARGO_HOME `
  -RustupHome $env:RUSTUP_HOME

.\orangefox\windows7\Build-Windows7.ps1 `
  -BuildRoot $buildRoot `
  -VisualCppPath 'C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Tools\MSVC\14.44.35207' `
  -WindowsSdkPath "$buildRoot\mozbuild-state\vs\Windows Kits\10"
```

The build uses `mozconfig.orangefox-win7`, `obj-orangefox-win7` and an isolated
Rust installation. `Prepare-WindowsRust.ps1` prepares the legacy COM bindings
in a separate copy of the bootstrapped Windows crate. After changing toolchain
paths in an existing build, run `Build-Windows7.ps1 -ConfigureOnly` first.

## Packaging

Stage the matching MSVC redistributables, downlevel UCRT and D3D compiler:

```powershell
.\orangefox\windows7\Stage-Runtime.ps1 `
  -ObjectDirectory .\obj-orangefox-win7 `
  -RuntimePath 'C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Redist\MSVC\14.44.35112\x64\Microsoft.VC143.CRT' `
  -UcrtPath "$buildRoot\mozbuild-state\vs\Windows Kits\10\Redist\10.0.28000.0\ucrt\DLLs\x64" `
  -D3DCompilerPath "$buildRoot\mozbuild-state\vs\Windows Kits\10\Redist\D3D\x64\d3dcompiler_47.dll"
```

Then run `Build-Windows7.ps1 -PackageOnly` with the same toolchain arguments.
`Build-Tests.ps1` builds the native, Rust, COM, I/O and runtime compatibility
tests. Run the generated executables beside the staged runtime DLLs; results
are written as JSON beside each executable.
