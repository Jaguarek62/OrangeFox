# Legacy Windows compatibility changes

- Resolve newer timing, DPI and CPU-information APIs dynamically.
- Select DirectComposition interfaces by capability and retain D3D11 HWND presentation.
- Preserve WebRender, the GPU process and sandboxing.
- Use native Default Programs and separate OrangeFox shell registrations.
- Keep the offline installer and app-local Microsoft runtime packaging.
- Provide `about:8support` for WebGL and graphics diagnostics.
- Add Windows 7 Rust, synchronization, COM and I/O compatibility on `vista-7`.

See the [support policy](../../README.md#windows-support),
[Windows 7 build instructions](../windows7/README.md) and
[Windows integration](WINDOWS81-INTEGRATION.md).
