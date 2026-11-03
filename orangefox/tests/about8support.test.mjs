/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  decodeGPUResults,
  evaluateAcceleration,
} from "../../browser/actors/About8Support.sys.mjs";

const hardware = () => ({
  features: {
    compositor: "webrender",
    hwCompositing: { status: "available" },
    webrender: { status: "available" },
    d3d11: { status: "available", warp: false },
  },
});
const results = () => ({
  tests: ["webgl", "webgl2"].map(context => ({
    context,
    created: true,
    pixelsCorrect: true,
    contextLost: false,
    renderer: "ANGLE (NVIDIA, NVIDIA GeForce 920M Direct3D11 vs_5_0 ps_5_0)",
    vendor: "NVIDIA",
    version: "WebGL",
    glError: 0,
    frames: 150,
    durationMs: 3000,
    fps: 50,
    readbackMs: 1,
    pixel: [0, 255, 64, 255],
  })),
});
const evaluate = (graphics, report) =>
  evaluateAcceleration(graphics, decodeGPUResults(JSON.stringify(report)));

test("D3D11 WebRender plus two successful GPU draws passes", () => {
  assert.equal(evaluate(hardware(), results()).status, "pass");
});

test("force-enabled hardware WebRender remains hardware", () => {
  const graphics = hardware();
  graphics.features.webrender.status = "force_enabled";
  assert.equal(evaluate(graphics, results()).status, "pass");
  graphics.features.d3d11.warp = true;
  assert.equal(evaluate(graphics, results()).status, "fail");
});

test("disabled WebRender cannot pass", () => {
  const graphics = hardware();
  graphics.features.webrender.status = "force_disabled";
  assert.equal(evaluate(graphics, results()).status, "inconclusive");
});
test("the legacy HWND path passes with native DirectComposition disabled", () => {
  const graphics = hardware();
  graphics.features.wrCompositor = {
    status: "unavailable:FEATURE_FAILURE_DCOMP_LEGACY_WINDOWS",
  };
  assert.equal(evaluate(graphics, results()).status, "pass");
});
test("software WebRender with a hardware D3D11 presentation still fails", () => {
  const graphics = hardware();
  graphics.features.compositor = "webrender_software_d3d11";
  assert.equal(evaluate(graphics, results()).status, "fail");
});
test("WARP is not hardware acceleration", () => {
  const graphics = hardware();
  graphics.features.d3d11.warp = true;
  assert.equal(evaluate(graphics, results()).compositor, "software");
});
test("a software WebGL renderer fails even with hardware WebRender", () => {
  const report = results();
  report.tests[1].renderer = "ANGLE (Microsoft Basic Render Driver Direct3D11)";
  assert.equal(evaluate(hardware(), report).status, "fail");
});
test("masked renderer data cannot produce a pass", () => {
  const report = results();
  report.tests[0].renderer = "Mozilla";
  assert.equal(evaluate(hardware(), report).status, "inconclusive");
});
for (const [key, value] of [
  ["contextLost", true],
  ["created", false],
  ["glError", 1282],
  ["frames", 0],
  ["error", "Shader compilation failed"],
]) {
  test(`render failure ${key} is reported`, () => {
    const report = results();
    report.tests[0][key] = value;
    assert.equal(evaluate(hardware(), report).status, "fail");
  });
}
test("readback pixels are checked independently of the success flag", () => {
  const report = results();
  report.tests[0].pixel = [0, 0, 0, 255];
  assert.equal(evaluate(hardware(), report).status, "fail");
});
test("missing pixel evidence cannot pass", () => {
  const report = results();
  delete report.tests[0].pixel;
  assert.equal(evaluate(hardware(), report).status, "fail");
});
for (const flag of ["wasHidden", "timedOut", "majorPerformanceCaveat"]) {
  test(`${flag} prevents an unsupported hardware claim`, () => {
    const report = results();
    report.tests[0][flag] = true;
    assert.equal(evaluate(hardware(), report).status, "inconclusive");
  });
}
test("context loss remains a failure when the tab was hidden", () => {
  const report = results();
  report.tests[0].wasHidden = true;
  report.tests[0].contextLost = true;
  assert.equal(evaluate(hardware(), report).status, "fail");
});
test("missing compositor evidence is inconclusive", () => {
  assert.equal(evaluate({}, results()).status, "inconclusive");
});
test("frame rate alone is not an acceleration verdict", () => {
  const report = results();
  report.tests[0].fps = 1;
  assert.equal(evaluate(hardware(), report).status, "pass");
});
test("duplicate contexts and oversized payloads are rejected", () => {
  const report = results();
  report.tests[1].context = "webgl";
  assert.throws(() => decodeGPUResults(JSON.stringify(report)));
  assert.throws(() => decodeGPUResults("x".repeat(65537)));
  assert.throws(() => decodeGPUResults("null"));
});
test("page data cannot select an output path", () => {
  const report = { ...results(), path: "C:\\Windows\\wrong.json" };
  assert.deepEqual(Object.keys(decodeGPUResults(JSON.stringify(report))), [
    "tests",
  ]);
});
