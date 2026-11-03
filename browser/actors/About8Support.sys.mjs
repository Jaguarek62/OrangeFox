/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const SOFTWARE_RENDERER =
  /software|swiftshader|warp|basic render|llvmpipe|softpipe|lavapipe|gdi generic/i;

export function decodeGPUResults(json) {
  if (typeof json !== "string" || json.length > 65536) {
    throw new Error("Invalid GPU report size");
  }
  const input = JSON.parse(json);
  if (!Array.isArray(input.tests) || input.tests.length !== 2) {
    throw new Error("Expected WebGL 1 and WebGL 2 results");
  }
  const tests = ["webgl", "webgl2"].map(context => {
    const matches = input.tests.filter(test => test?.context === context);
    if (matches.length !== 1) {
      throw new Error("Missing or duplicate WebGL result");
    }
    const source = matches[0];
    const result = { context };
    for (const key of [
      "created",
      "pixelsCorrect",
      "contextLost",
      "timedOut",
      "wasHidden",
      "majorPerformanceCaveat",
    ]) {
      result[key] = source[key] === true;
    }
    for (const key of ["renderer", "vendor", "version", "error"]) {
      result[key] =
        typeof source[key] === "string" ? source[key].slice(0, 4096) : "";
    }
    for (const key of [
      "frames",
      "durationMs",
      "fps",
      "readbackMs",
      "glError",
    ]) {
      result[key] =
        Number.isFinite(source[key]) && source[key] >= 0 ? source[key] : null;
    }
    result.pixel =
      Array.isArray(source.pixel) && source.pixel.length === 4
        ? source.pixel.map(value =>
            Number.isInteger(value) && value >= 0 && value <= 255 ? value : null
          )
        : null;
    result.pixelsCorrect &&=
      result.pixel?.every(
        (value, index) =>
          value !== null && Math.abs(value - [0, 255, 64, 255][index]) <= 2
      ) === true;
    return result;
  });
  return { tests };
}

function compositorState(graphics) {
  const features = graphics?.features;
  const available = feature =>
    ["available", "force_enabled"].includes(feature?.status);
  const name =
    typeof features?.compositor === "string"
      ? features.compositor.toLowerCase()
      : "";
  if (
    SOFTWARE_RENDERER.test(name) ||
    name === "basic" ||
    features?.d3d11?.warp === true
  ) {
    return "software";
  }
  if (
    name === "webrender" &&
    available(features.hwCompositing) &&
    available(features.webrender) &&
    available(features.d3d11) &&
    features.d3d11.warp === false
  ) {
    return "hardware";
  }
  return "unknown";
}

function webglState(test) {
  if (
    !test.created ||
    test.contextLost ||
    test.error ||
    (test.glError !== null && test.glError !== 0)
  ) {
    return "failed";
  }
  if (test.wasHidden || test.timedOut) {
    return "inconclusive";
  }
  if (
    !test.created ||
    !test.pixelsCorrect ||
    test.contextLost ||
    test.glError !== 0 ||
    !(test.frames > 1)
  ) {
    return "failed";
  }
  if (SOFTWARE_RENDERER.test(test.renderer)) {
    return "software";
  }
  if (
    !test.majorPerformanceCaveat &&
    /Direct3D11|D3D11/i.test(test.renderer) &&
    /\b(?:Intel|NVIDIA|AMD|ATI|Radeon|GeForce)\b/i.test(test.renderer)
  ) {
    return "hardware";
  }
  return "unknown";
}

export function evaluateAcceleration(graphics, results) {
  const compositor = compositorState(graphics);
  const tests = results.tests.map(test => ({
    context: test.context,
    state: webglState(test),
  }));
  let status = "inconclusive";
  if (
    compositor === "software" ||
    tests.some(test => ["software", "failed"].includes(test.state))
  ) {
    status = "fail";
  } else if (
    compositor === "hardware" &&
    tests.every(test => test.state === "hardware")
  ) {
    status = "pass";
  }
  return { status, compositor, tests };
}
