# Extended kernel startup policy

OrangeFox targets native Windows APIs. An active Second System runtime is an
unsupported execution environment and must stop startup, including when its
reported Windows version is 10 or 11. Installing Second System for other
applications is allowed; a registry key or files on disk alone do not block
OrangeFox. The user's R7 Windows 8.1 results were collected without this
runtime according to the user and are not reclassified by this change.

## Inspected evidence

The user supplied Second System 3.35 for Windows 8.1, dated 2026-10-31.
The archive SHA-256 is
`6bf76d2f297c0abc53a5e970d906c5d576a2fae4ed23464fc35d849a4e27e6a7`.
Its manual, registry definitions and PE metadata were inspected without
executing its installer or DLLs. No third-party binaries or manual are
included in the OrangeFox source or distribution.

The manual identifies `ntdlx.dll` as the injected NTDLL wrapper. The installer
registers its path in `HKCU\Software\LSC\SecondSystem`, using `Ntdll64Path`
or `Ntdll32Path`. The classic/services mappings also replace NTDLL with
`p_ntb.dll` and KERNEL32 with `pwrb_k32.dll`; regular profiles use
`pwrs_k32.dll`. The Shell profile can retain the real OS version while still
loading wrappers. The manual's way to exclude an application is **Second
System Config > Disable Second System**; its disabled profile is `Passive`.

## Implementation

`LauncherMain` checks before launcher registry bookkeeping, the child-process
fast return, XUL, skeleton UI and browser profile initialization. It checks
the current process for the known NTDLL/KERNEL32 wrapper module names, plus
the exact configured NTDLL module path. NT/DOS extended path prefixes and
expandable registry paths are supported. The configured path also permits
updated wrapper filenames without a version or hash allowlist.

Detection returns `ERROR_NOT_SUPPORTED` (50). Interactive startup displays an
OrangeFox error with the per-application exclusion instructions. Child,
background-task and command-line headless launches exit without a modal
dialog. There is no preference or environment bypass. OrangeFox does not
change Second System's settings, system DLLs or the user's browser profile.
WebRender, hardware decoding and GPU sandbox settings are unchanged.

This is a compatibility check, not an attestation or anti-tampering system.
It detects the inspected runtime identities and registered loader path;
unknown extended kernels, deliberately hidden modules or a future change
to the injection architecture can require an updated detector. It does not
certify that the entire operating system is unmodified.

## Local validation

- Native build succeeds with zero compiler warnings.
- `TestWindowsKernelCompatibility` passes on the Windows 11 development host:
  clean startup, loaded and unloaded configured paths, both path prefixes,
  environment expansion, another directory with the same basename, empty,
  relative and oversized values. The test uses its own volatile registry
  key, which is deleted afterwards.
- Four benign, locally compiled fixture DLLs were loaded into suspended
  instances of the actual OrangeFox executable. Each known wrapper name
  causes exit 50 before the requested test profile is created. These DLLs
  contain no Second System code.
- With the same fixture files present only on disk, normal headless version
  startup exits successfully. No Second System installer or runtime was run.
- The packaged browser passes 34 expected browser checks, with no unexpected
  failures, on the Windows 11 host: actual hardware H.264/VP9 decoding,
  WebRender, WebGL 1/2 and native DirectComposition. The test harness maps
  the bundled blocker's external filter-list host to localhost to keep its
  background requests inside the harness's local-network restriction.
  An earlier attempt to relax that restriction invalidated automation-only
  APIs and is not counted as a passing run. The final passing run retains
  the restriction; the test-only DNS override is not shipped.

The returned R7a Windows 8.1 results report an actual refusal dialog with
Second System enabled and successful startup after selecting `Passive` for
the test executable. The accompanying inspection reports native NTDLL and
no Second System modules in the browser, GPU and RDD processes afterwards.
This supports the tested per-application enable/disable behavior. It is not
a universal test of other kernels or all future Second System versions.
