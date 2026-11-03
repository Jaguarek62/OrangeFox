# OrangeFox validation summary

This is a public technical summary. Raw machine reports, profile databases,
local paths and delivery records are excluded from the source repository.
Historical observations apply to the tested revision and configuration only.

## Windows 8.1 hardware check (R3)

An earlier R3 x64 build completed a short acceleration check on Windows 8.1
with Intel integrated graphics. Native DirectComposition initialized through
Device2 / DesktopDevice, Visual2 and a composition target. Surface initialization,
ANGLE interoperation, composition swapchain attachment and a real `Present`
succeeded. WebRender and WebGL 1/2 reported hardware acceleration.

The optional Device4 interface was unavailable (`E_NOINTERFACE`); this did not
prevent the working Device2 path. This result supports capability-based selection
and retaining the hardware D3D11 HWND fallback. It does not validate NVIDIA
rendering, Windows 8, video decoding, suspend/resume or long-duration operation.

## OrangeFox 0.1 Beta (R5)

Historical local checks on Windows 11 covered the product version, themes,
Czech locale selection, new tab behavior, navigation, page images and the absence
of unsupported codec Store handoffs on legacy Windows. Four browser tests had
111 passing assertions, six expected preference-change TODOs and no unexpected
results. Installer platform and isolated registration fixtures each had 20
passing checks. Package payload and archive integrity checks also passed.

The final R5 package has not been fully validated on physical Windows 8.1 or
Windows 10. The earlier R3 graphics result is not a substitute for installation,
upgrade, uninstall, shell integration and sustained use tests of the final Beta.
Windows 8 and the Vista/7 development branch require separate target validation.

This source publication changes documentation, ignore rules and the fork's PR
workflow guard. It does not rebuild or upgrade Gecko, replace graphics code,
disable the GPU sandbox, or publish a binary release.
