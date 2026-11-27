# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

eight-support-title = OrangeFox Windows 8.1 GPU diagnostics
eight-support-description = Test WebGL rendering and collect the active compositor, graphics adapters, drivers and graphics decision log. The JSON report is saved directly to your Desktop. The GPU test does not upload this report.
eight-support-scope = This is a short rendering test, not a stability benchmark. A pass requires hardware WebRender and both WebGL tests on a detected hardware D3D11 renderer. Video decoding is not tested.
eight-support-run = Run GPU test and save to Desktop
eight-support-retry = Retry saving to Desktop
eight-support-ready = Ready. Each run creates a separate report.
eight-support-running = Running GPU tests…
eight-support-webgl-heading = Rendering tests
eight-support-foreground = Keep this tab and window visible until both tests finish. Each animation runs for about three seconds. A hidden tab or missing renderer information gives an inconclusive result.
eight-support-webgl1 = WebGL 1
eight-support-webgl2 = WebGL 2
eight-support-canvas1 = WebGL 1 shader test
    .aria-label = WebGL 1 shader test
eight-support-canvas2 = WebGL 2 shader test
    .aria-label = WebGL 2 shader test
eight-support-details = Report details
eight-support-initial-saved = Recovery report saved: { $path }
eight-support-saved = Report saved: { $path }
eight-support-error = Test or save failed: { $error }
eight-support-pass = PASS — Hardware WebRender and both WebGL rendering tests passed.
eight-support-fail = FAIL — Software rendering or a rendering failure was detected. See the report.
eight-support-inconclusive = INCONCLUSIVE — There is not enough evidence to confirm hardware acceleration. See the report.
eight-support-test-hardware = Hardware D3D11 rendering verified.
eight-support-test-software = Software rendering detected.
eight-support-test-failed = Rendering test failed.
eight-support-test-unknown = Renderer could not be identified reliably.
eight-support-test-inconclusive = Test was interrupted, hidden or timed out.
