# Windows 8.1 D3D11 video image failure

## Evidence

The report identifies OrangeFox R6, Gecko 162.0a1, BuildID
`20261111115137`, Windows 8.1 Pro x64 build 9600, RTX 2060 and driver
`30.0.14.7411`. The live capture lasted 178.328 seconds, not ten minutes.
It contains 4,015 generic warnings with `Failed to create a D3D image`,
14 detailed `NS_ERROR_DOM_MEDIA_DECODE_ERR` messages with that text, and
178 additional undecodable-source messages. These are message counts, not
counts of independent failures. The capture was stopped after reported
playback degradation. Disabling hardware decoding restored 720p60 according
to the user, including after the logger was disconnected and the browser
restarted. No controlled measurement establishes the logger's effect.

The raw capture contains browsing details and remains outside source control.
It does not identify the codec, HRESULT, source/destination texture formats
or the exact failing operation inside `CopyTextureToImage`.

## Verified source path

R6 source revision `9f582d40ca659bdafea177a23ef37bb77fcaf014` contains the
reported error in `FFmpegVideoDecoder::CreateImageD3D11`. `ConfigureForSize`
and the texture QueryInterface have different errors, so this message occurs
after those operations succeeded. The zero-copy wrapper returns S_OK with
the valid output argument used here. This points to the texture-copy path,
which can fail during allocation, synchronization, or color conversion.

There is a definite compatibility defect in the conversion path:
`VideoProcessorD3D11::Create` rejects a missing `ID3D11VideoContext1`.
That interface and its ColorSpace1 methods require Windows 10. The base
`ID3D11VideoContext` and its original stream/output color-space methods are
available starting with Windows 8. When native YUV texture sharing is not
usable, `D3D11RecycleAllocator` selects BGRA and the decoder needs this
converter. The R6 rejection prevents that conversion on Windows 8.1.

This defect is a candidate explanation for the reported failure, not proof
that every captured failure reached this particular branch.

## Candidate correction

- Query the concrete interfaces. Accept E_NOINTERFACE for VideoContext1 when
  the base video device/context are available. Other COM errors still fail.
- Preserve ColorSpace1 processing when the newer interface exists.
- Use original D3D11 stream/output color-space methods for SDR BT.601/BT.709
  on the base interface. Query device capabilities; full-range YUV requires
  advertised nominal-range support. Limited range can use the documented
  driver default when that capability is absent.
- Reject unsupported HDR/wide-gamut colorimetry rather than describe it as a
  supported legacy conversion.
- Include the HRESULT, copy/zero-copy path, DXGI format and texture dimensions
  in the FFmpeg failure detail. No URL or user data is added to that detail.

No OS-version-only gate, hardware-decoding disable, WebRender disable, driver
blocklist bypass or sandbox exception is introduced.

## Validation

Six native gtests pass on the Windows 11 hardware test host. They exercise
the actual GPU video processor and read back pixels: legacy BT.601/BT.709,
limited/full YUV range, rejection of unsupported colorimetry, capability
requirements and the normal factory/modern path. Tests force the base
interface path without adding a runtime preference. They are not Windows
8.1 or RTX 2060 acceptance results.

The browser regression test plays VP9 and H.264 fixtures with NV12 texture
sharing and zero-copy disabled in its isolated test profile. Its strict lab
mode requires the reader to report actual hardware decoding in the GPU
process, decoded/presented frames and no media error. This strict playback
test passes on the Windows 11 host. Native logs confirm NV12 (DXGI 103) to
BGRA (DXGI 87) copying/conversion in the GPU process. The packaged
`about:8support` test also passes hardware WebRender, WebGL 1/2 and native
DirectComposition presentation. Both browser test files finish with no
unexpected failures. Scoped clang-format and ESLint checks pass.

The returned R7 physical Windows 8.1 reports identify the intended build
`20261116095632`, RTX 2060 and driver `30.0.14.7411`. Normal failed playing
H.264; Copy played VP9 at 1920x1080 at 60 fps with zero dropped frames out
of 5,327, without reported flicker. These modes used different codecs and
changed two preferences, so this is not a controlled codec comparison.
Actual hardware versus software decoding was not recorded; enabled hardware
decoding preferences alone do not prove the active decoder.

Both reports pass hardware WebRender and WebGL 1/2. Native DirectComposition
presentation succeeds with Device2/Desktop/Visual2 and Commit; Device3/4
and composition textures are unavailable. Both reports also contain
`D3D11TextureData::Create` texture-allocation failures with E_INVALIDARG
(`0x80070057`) at video sizes. The recorded message lacks the DXGI format,
binding and sharing flags needed to identify the rejected descriptor.
Consequently the R7 converter correction is insufficient to declare the
original playback problem fixed. The raw reports remain outside source
control. Test profiles are separate from the user's working profile.

## R7a results and R8 sharing correction

The returned R7a archive identifies build `20261116104610`. Its Normal report
contains six NV12 allocation errors at 1920x1080 and 854x480. Copy plays VP9
1080p60 with zero dropped frames out of 512 in the observed screenshot, but
also records one BGRA allocation failure at 132x132. Both cases use bind
flags `0x28`, misc flags `0x802` and allocation flags `0x40`. Local source
confirms that `0x40` is `ALLOC_MANUAL_SYNCHRONIZATION`. The error is before
shared-handle creation. Counts are diagnostic snapshots, not failure rates;
the decoder and frame-sharing path were not measured in these reports.

The ordinary sharing capability test uses misc flags `0x900`. Its success
does not establish support for the failing `0x802` descriptor. A standalone
native probe now tests both descriptors, plus unshared and legacy shared
controls, at all three reported dimensions for NV12 and BGRA. It creates
actual resources, opens shared handles on a second device, synchronizes
access and compares every logical pixel byte after staging readback.
The debug device, when available, is separate from the production-flags
device. No debug-layer installation or driver change is performed.

On the Windows 11 development host, all 72 descriptor cases pass creation
and pixel readback across the physical NVIDIA adapter and a WARP control.
In a clean Windows 8.1 build 9600 VM, VMware BGRA `0x802` creation fails with
E_INVALIDARG, while `0x900` succeeds including cross-device pixel readback.
VMware NV12 fails in every tested sharing mode, a distinct format limitation.
Windows 8.1 WARP supports NV12 and BGRA in the controls and keyed NT sharing,
but rejects `0x802` for both formats. These are native API compatibility
results, not physical RTX 2060 decoding acceptance results.

R8 adds `CreateForVideo` and a bounded sharing retry to the video recycle
allocator. Only E_INVALIDARG from exact `SHARED_NTHANDLE | SHARED` allocation
permits a retry with `SHARED_NTHANDLE | SHARED_KEYEDMUTEX`. Success changes
the effective allocation flags and caches keyed allocation in that video
allocator; a device change clears this state. Pool compatibility checks
synchronization flags for BGRA as well as YUV formats. General texture
clients, unrelated allocation failures and the working modern path retain
their existing behavior. Other sharing call sites are not silently changed.

`D3D11TextureData` discovers and locks the actual keyed mutex. The existing
DXVA copy/conversion producer already acquires/releases key 0 and skips its
SyncObject synchronization when a mutex is present. WebRender's DXGI texture
host independently discovers the mutex and acquires/releases key 0. NT
handle creation and transport remain unchanged. The standalone probe calls
the same production retry helper and verifies the key-0 protocol on Windows
8.1, including NV12 WARP and BGRA hardware. All those supported-format
fallback cases pass readback. This does not establish NV12 support on VMware.

Four new native regression tests pass: actual keyed allocation after an
injected first E_INVALIDARG, preservation of unrelated error results, no
retry for other descriptors, and the cached production video factory's
mutex ownership across two devices. The six existing converter tests also
pass. The packaged browser passes 34 expected browser checks with zero
unexpected failures on the Windows 11 host.

The new controlled playback tool uses an original synthetic H.264 Main
level 4.2, 1920x1080, 60 fps clip generated through Media Foundation. It uses
the same file in four independent NV12/zero-copy combinations and records
the actual decoder, hardware flag, frame counters and media error. It takes
two snapshots using temporary loopback Marionette; it subscribes to no
console stream and starts no profiler. The tool verifies the executable,
fixture, profile and BuildID before playback and closes its controlled
browser afterwards. It never opens the normal browser profile. Short host
tests confirm actual GPU-remote hardware H.264 decoding in all four modes.

Physical RTX 2060 acceptance of R8 remains pending. No complete YouTube,
sleep/resume, HDR or long-duration stability claim follows from these tests.

## API references

- [VideoContext1 minimum Windows version](https://learn.microsoft.com/en-us/windows/win32/api/d3d11_1/nn-d3d11_1-id3d11videocontext1).
- [Original stream color-space method](https://learn.microsoft.com/en-us/windows/win32/api/d3d11/nf-d3d11-id3d11videocontext-videoprocessorsetstreamcolorspace).
- [Original output color-space method](https://learn.microsoft.com/en-us/windows/win32/api/d3d11/nf-d3d11-id3d11videocontext-videoprocessorsetoutputcolorspace).
- [Legacy color-space fields](https://learn.microsoft.com/en-us/windows/win32/api/d3d11/ns-d3d11-d3d11_video_processor_color_space).
- [Nominal-range device capability](https://learn.microsoft.com/en-us/windows/win32/api/d3d11/ne-d3d11-d3d11_video_processor_device_caps).
