# Windows 8.1 D3D11 diagnostics

These are isolated compatibility tests, not a replacement browser installer.
Keep raw results, profiles and compiled output outside the source tree.

`D3D11TextureProbe.cpp` reproduces the reported BGRA/NV12 descriptors with
misc flags 0, 2, 0x802 and 0x900 at 1920x1080, 854x480 and 132x132. For each
physical adapter it creates devices with BGRA flags and decoder flags.
`--include-warp` adds an explicitly labelled software control. A separate
optional debug device contributes validation messages. Each supported shared
case opens the handle on another device and checks synchronized pixel
readback. The `productionFallback` fields exercise the same retry helper
used by `D3D11TextureData::CreateForVideo`. API probes do not establish actual
video hardware decoding or sandboxed-browser acceptance.

Build the native probe from a configured Windows compiler environment:

```powershell
clang-cl /std:c++17 /O2 /MT /I. orangefox/windows81/diagnostics/D3D11TextureProbe.cpp /link /SUBSYSTEM:CONSOLE,6.02 /OSVERSION:6.2 d3d11.lib dxgi.lib advapi32.lib
```

`GenerateVideoFixture.cpp` generates an original moving-luminance-bar clip:
H.264 Main, level 4.2, 1920x1080 at 60 fps, ten seconds, without audio.
Build it with `mfplat.lib mfreadwrite.lib mfuuid.lib ole32.lib` and pass a new
MP4 output path. The generator and its frames contain no third-party video.

`Test-Video.py` and `Capture-Video.js` run the same clip in fresh, owned
profiles for `Normal`, `NoZeroCopy`, `NoNV12` or `Copy`. The executable and
fixture hashes must match the test package manifest. A temporary loopback
Marionette session verifies the actual profile and BuildID before using a
system sandbox to collect two media snapshots. It records the decoder's
reported hardware status, not merely a preference or capability entry.
The decoder's `nv12` name describes its output; it does not alone identify
the selected shared-texture/copy path.

The standalone test package carries the unmodified official CPython 3.12.10
embeddable runtime, including its license, for this one-off local client.
It is not installed, added to PATH, or used by the browser. The package was
obtained from Python.org and the interpreter/DLL signatures verified as
Python Software Foundation. Its ZIP SHA-256 is
`4acbed6dd1c744b0376e3b1cf57ce906f9dc9e95e68824584c8099a63025a3c3`.
The test bundle also supplies application-local UCRT DLLs from the same
browser runtime where available, preserving the official Python files.
[Python 3.12 platform requirements](https://docs.python.org/3.12/using/windows.html)
include Windows 8.1. This test distribution does not update the Gecko base.

Second System must be disabled for the test browser and native probe using
its own per-application configuration. The native probe also refuses a
detected active runtime. No script changes Second System's registry settings,
drivers, GPU sandbox, WebRender or the user's normal browser preferences.
