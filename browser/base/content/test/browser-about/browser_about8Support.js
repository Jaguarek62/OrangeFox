/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

add_task(async function test_gpu_report_saved_to_desktop() {
  const { About8SupportParent } = ChromeUtils.importESModule(
    "resource:///actors/About8SupportParent.sys.mjs"
  );
  const directory = await IOUtils.createUniqueDirectory(
    PathUtils.tempDir,
    "orangefox-8support-test"
  );
  const desktop = sinon
    .stub(About8SupportParent, "getDesktopDirectory")
    .returns(directory);
  try {
    await BrowserTestUtils.withNewTab(
      { gBrowser, url: "about:8support" },
      async browser => {
        const { path, report } = await SpecialPowers.spawn(
          browser,
          [],
          async () => {
            content.document.getElementById("run-test").click();
            await ContentTaskUtils.waitForCondition(
              () => {
                const text =
                  content.document.getElementById("report").textContent;
                return text && JSON.parse(text).stage === "complete";
              },
              "GPU test and Desktop export completed",
              100,
              300
            );
            return {
              path: JSON.parse(
                content.document
                  .getElementById("save-location")
                  .getAttribute("data-l10n-args")
              ).path,
              report: JSON.parse(
                content.document.getElementById("report").textContent
              ),
            };
          }
        );
        Assert.equal(
          PathUtils.parent(path),
          directory,
          "Report uses the resolved Desktop directory"
        );
        Assert.ok(
          PathUtils.filename(path).startsWith("OrangeFox-8support-"),
          "Report filename is recognizable"
        );
        const saved = await IOUtils.readJSON(path);
        info(JSON.stringify(saved.graphicsAfter.directComposition));
        const expectedPresentation = Services.env.get(
          "ORANGEFOX_EXPECT_PRESENTATION"
        );
        if (expectedPresentation) {
          Assert.equal(
            saved.evaluation.status,
            "pass",
            "Hardware acceleration remains active"
          );
          const evidence =
            saved.graphicsAfter.directComposition.evidence.join("\n");
          if (["device2", "dcomp"].includes(expectedPresentation)) {
            if (expectedPresentation === "device2") {
              Assert.ok(
                evidence.includes("factory=2"),
                "Device2 factory was exercised"
              );
            }
            Assert.ok(
              evidence.includes("target/Visual2/Commit ready"),
              "Required native COM operations passed"
            );
            Assert.ok(
              evidence.includes("native surface EndDraw succeeded") ||
                evidence.includes("native swapchain Present succeeded"),
              "A native DirectComposition layer presented a frame"
            );
          } else {
            Assert.ok(
              evidence.includes("hardware D3D11 HWND"),
              "Hardware HWND fallback remains usable"
            );
          }
        }
        let reportCopy = Services.env.get("ORANGEFOX_GPU_REPORT");
        if (AppConstants.platform === "win") {
          reportCopy = reportCopy.replaceAll("/", "\\");
        }
        if (reportCopy) {
          await IOUtils.writeJSON(reportCopy, saved);
        }
        Assert.equal(saved.stage, "complete", "A completed report is on disk");
        Assert.equal(
          saved.application.buildID,
          Services.appinfo.appBuildID,
          "Report identifies the build"
        );
        Assert.equal(
          saved.webgl.tests.length,
          2,
          "Both WebGL versions were attempted"
        );
        for (const result of saved.webgl.tests) {
          info(JSON.stringify(result));
          if (result.created && !result.contextLost) {
            Assert.ok(
              result.pixelsCorrect,
              `${result.context} shader pixels are correct`
            );
            Assert.equal(
              result.glError,
              0,
              `${result.context} has no GL error`
            );
          }
        }
        Assert.equal(
          saved.evaluation.status,
          report.evaluation.status,
          "Displayed and saved results agree"
        );
        Assert.ok(
          ["pass", "fail", "inconclusive"].includes(saved.evaluation.status),
          "Software CI renderers do not have to pass"
        );

        const recovery = await SpecialPowers.spawn(browser, [], async () => {
          const page = content.wrappedJSObject;
          const begin = await page.RPMSendQuery("About8Support:Begin");
          let rejected = false;
          try {
            await page.RPMSendQuery(
              "About8Support:Finish",
              JSON.stringify({ tests: [] })
            );
          } catch {
            rejected = true;
          }
          return { path: begin.path, rejected };
        });
        Assert.notEqual(
          recovery.path,
          path,
          "A repeated run creates another file"
        );
        Assert.ok(recovery.rejected, "Malformed reports are rejected");
        Assert.equal(
          (await IOUtils.readJSON(recovery.path)).stage,
          "started",
          "A recovery report survives an unfinished test"
        );
        Assert.equal(
          (await IOUtils.readJSON(path)).stage,
          "complete",
          "The previous completed report is preserved"
        );
      }
    );
  } finally {
    desktop.restore();
    await IOUtils.remove(directory, { recursive: true });
  }
});
