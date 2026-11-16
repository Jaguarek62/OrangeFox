# Windows compatibility

See the [support policy](../../README.md#windows-support) for supported configurations.

Optional Windows APIs are resolved at runtime, with legacy fallbacks for DPI,
timing, CPU information and graphics presentation. SDK declarations remain
available for newer interfaces without making every interface a runtime requirement.

DirectComposition uses capability detection and falls back to hardware D3D11
HWND presentation. Windows 8/8.1 shell integration uses native Default Programs,
its own application identity and the original desktop WinRT notification APIs.

The `vista-7` branch adds Windows 7 work for Rust, synchronization, timing,
COM and sandbox compatibility. Its build configuration is documented
[here](../windows7/README.md).

## Tools

- `probe-windows-exports.ps1`: inventory system DLL exports.
- `inspect-windows-package.py`: inspect PE headers and imports.
- `check-package-runtime.ps1`: check packaged runtime files.
- [`about:8support` and collection scripts](../windows81/README.md): graphics
  and system diagnostics.
