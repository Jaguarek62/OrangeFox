# DirectComposition on Windows 8/8.1

OrangeFox selects DirectComposition by available COM interfaces and device
operations. It can use the Device2 factory when newer factories are unavailable.
Features requiring newer interfaces are enabled separately.

If native composition cannot initialize, the browser keeps the hardware D3D11
HWND presentation path. WebRender, the GPU process and driver blocklists remain
active.

## Diagnostics

`about:8support` records graphics capabilities, the selected presentation path
and DirectComposition operation results in its JSON report.

- `gfx.webrender.dcomp-win.force-device2` selects the older factory for comparison.
- `Spustit-test-Device2.cmd` uses that factory with a separate profile.
- `Spustit-test-HWND.cmd` selects HWND presentation with a separate profile.

The standard launcher uses automatic capability detection.
