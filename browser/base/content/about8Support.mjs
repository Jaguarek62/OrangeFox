/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* global RPMSendQuery */

const runButton = document.getElementById("run-test");
const retryButton = document.getElementById("retry-save");
const statusElement = document.getElementById("status");
const saveLocation = document.getElementById("save-location");
let pendingResults;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const error = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(error || "Shader compilation failed");
  }
  return shader;
}

async function testWebGL(context) {
  const oldCanvas = document.getElementById(context);
  const canvas = oldCanvas.cloneNode(false);
  oldCanvas.replaceWith(canvas);
  const result = {
    context,
    created: false,
    pixelsCorrect: false,
    contextLost: false,
    timedOut: false,
    wasHidden: document.hidden,
    majorPerformanceCaveat: false,
    renderer: "",
    vendor: "",
    version: "",
    error: "",
    frames: 0,
  };
  const visibilityChanged = () => {
    result.wasHidden ||= document.hidden;
  };
  document.addEventListener("visibilitychange", visibilityChanged);
  let gl;
  let vertex;
  let fragment;
  let program;
  let buffer;
  const lost = event => {
    event.preventDefault();
    result.contextLost = true;
  };
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextcreationerror", event => {
    result.error = event.statusMessage;
  });
  try {
    const options = {
      alpha: false,
      antialias: false,
      preserveDrawingBuffer: true,
      failIfMajorPerformanceCaveat: true,
    };
    gl = canvas.getContext(context, options);
    if (!gl) {
      result.majorPerformanceCaveat = true;
      gl = canvas.getContext(context, {
        ...options,
        failIfMajorPerformanceCaveat: false,
      });
    }
    if (!gl) {
      result.error ||= "WebGL context unavailable";
      return result;
    }
    result.created = true;
    result.error = "";
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    result.renderer = gl.getParameter(
      debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER
    );
    result.vendor = gl.getParameter(
      debug ? debug.UNMASKED_VENDOR_WEBGL : gl.VENDOR
    );
    result.version = gl.getParameter(gl.VERSION);
    const webgl2 = context === "webgl2";
    const prefix = webgl2 ? "#version 300 es\n" : "";
    vertex = compileShader(
      gl,
      gl.VERTEX_SHADER,
      `${prefix}
      ${webgl2 ? "in" : "attribute"} vec2 position;
      uniform mediump float phase;
      void main() { gl_Position = vec4(position.x + sin(phase) * 0.1, position.y, 0.0, 1.0); }
    `
    );
    fragment = compileShader(
      gl,
      gl.FRAGMENT_SHADER,
      `${prefix}
      precision mediump float;
      uniform mediump float phase;
      ${webgl2 ? "out vec4 fragmentColor;" : ""}
      void main() { ${webgl2 ? "fragmentColor" : "gl_FragColor"} = vec4(abs(sin(phase)), 1.0, 0.25, 1.0); }
    `
    );
    program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || "Shader link failed");
    }
    gl.useProgram(program);
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const phase = gl.getUniformLocation(program, "phase");
    gl.viewport(0, 0, canvas.width, canvas.height);
    const draw = value => {
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(phase, value);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };
    const start = performance.now();
    await new Promise(resolve => {
      let frame;
      const timeout = setTimeout(() => {
        result.timedOut = true;
        cancelAnimationFrame(frame);
        resolve();
      }, 6000);
      const tick = now => {
        try {
          if (gl.isContextLost()) {
            result.contextLost = true;
            clearTimeout(timeout);
            resolve();
            return;
          }
          draw((now - start) / 500);
          result.frames++;
          if (now - start >= 3000) {
            clearTimeout(timeout);
            resolve();
          } else {
            frame = requestAnimationFrame(tick);
          }
        } catch (error) {
          result.error = String(error);
          clearTimeout(timeout);
          resolve();
        }
      };
      frame = requestAnimationFrame(tick);
    });
    result.durationMs = performance.now() - start;
    result.fps = (result.frames * 1000) / result.durationMs;
    draw(0);
    const pixel = new Uint8Array(4);
    const readStart = performance.now();
    gl.readPixels(
      canvas.width / 2,
      canvas.height / 2,
      1,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      pixel
    );
    result.readbackMs = performance.now() - readStart;
    result.pixel = Array.from(pixel);
    result.glError = gl.getError();
    result.contextLost ||= gl.isContextLost();
    result.pixelsCorrect = pixel.every(
      (value, index) => Math.abs(value - [0, 255, 64, 255][index]) <= 2
    );
  } catch (error) {
    result.error = String(error);
  } finally {
    document.removeEventListener("visibilitychange", visibilityChanged);
    canvas.removeEventListener("webglcontextlost", lost);
    if (gl) {
      if (buffer) {
        gl.deleteBuffer(buffer);
      }
      if (program) {
        gl.deleteProgram(program);
      }
      if (vertex) {
        gl.deleteShader(vertex);
      }
      if (fragment) {
        gl.deleteShader(fragment);
      }
    }
  }
  return result;
}

async function saveResults() {
  retryButton.disabled = true;
  try {
    const { path, report } = await RPMSendQuery(
      "About8Support:Finish",
      pendingResults
    );
    document.l10n.setAttributes(
      statusElement,
      `eight-support-${report.evaluation.status}`
    );
    document.l10n.setAttributes(saveLocation, "eight-support-saved", { path });
    for (const test of report.evaluation.tests) {
      document.l10n.setAttributes(
        document.getElementById(`${test.context}-result`),
        `eight-support-test-${test.state}`
      );
    }
    document.getElementById("report").textContent = JSON.stringify(
      report,
      null,
      2
    );
    retryButton.hidden = true;
    runButton.disabled = false;
    pendingResults = null;
  } catch (error) {
    document.l10n.setAttributes(statusElement, "eight-support-error", {
      error: String(error),
    });
    retryButton.hidden = false;
  } finally {
    retryButton.disabled = false;
  }
}

runButton.addEventListener("click", async () => {
  runButton.disabled = true;
  retryButton.hidden = true;
  document.l10n.setAttributes(statusElement, "eight-support-running");
  try {
    const { path, report } = await RPMSendQuery("About8Support:Begin");
    document.l10n.setAttributes(saveLocation, "eight-support-initial-saved", {
      path,
    });
    document.getElementById("report").textContent = JSON.stringify(
      report,
      null,
      2
    );
    const tests = [];
    for (const context of ["webgl", "webgl2"]) {
      tests.push(await testWebGL(context));
    }
    pendingResults = JSON.stringify({ tests });
    await saveResults();
  } catch (error) {
    document.l10n.setAttributes(statusElement, "eight-support-error", {
      error: String(error),
    });
    runButton.disabled = false;
  }
});
retryButton.addEventListener("click", saveResults);

async function loadDiagnosticsSettings() {
  const state = await RPMSendQuery("About8Support:DiagnosticsState");
  if (!state.applicable) {
    return;
  }
  const checkbox = document.getElementById("send-diagnostics");
  const info = document.getElementById("diagnostics-info");
  function show(current) {
    checkbox.checked = current.enabled;
    if (!current.configured) {
      document.l10n.setAttributes(info, "orangefox-diagnostics-unconfigured");
    } else {
      info.removeAttribute("data-l10n-id");
      info.textContent = "";
    }
  }
  show(state);
  document.getElementById("diagnostics").hidden = false;
  checkbox.addEventListener("change", async event => {
    if (!event.isTrusted) {
      return;
    }
    checkbox.disabled = true;
    try {
      show(
        await RPMSendQuery(
          "About8Support:SetDiagnosticsEnabled",
          checkbox.checked
        )
      );
    } catch {
      checkbox.checked = !checkbox.checked;
      document.l10n.setAttributes(info, "orangefox-diagnostics-change-error");
    } finally {
      checkbox.disabled = false;
    }
  });
}
loadDiagnosticsSettings().catch(console.error);
