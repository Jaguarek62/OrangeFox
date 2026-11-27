/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

add_task(async function test_hardware_video_copy_conversion() {
  const expectHardware =
    Services.env.get("ORANGEFOX_VIDEO_EXPECT_HARDWARE") === "1";
  const url =
    "https://example.com/browser/dom/media/test/browser/file_empty_page.html";
  for (const file of ["vp9.webm", "gizmo.mp4"]) {
    await BrowserTestUtils.withNewTab(url, async browser => {
      const result = await SpecialPowers.spawn(browser, [file], async name => {
        const video = content.document.createElement("video");
        video.muted = true;
        video.loop = true;
        video.src = name;
        content.document.body.append(video);
        try {
          await video.play();
          await ContentTaskUtils.waitForCondition(
            () => video.error || video.currentTime > 1.5,
            "Video frames advance through the copy/conversion path"
          );
          const debug = await SpecialPowers.wrap(video).mozRequestDebugInfo();
          const quality = video.getVideoPlaybackQuality();
          return {
            error: video.error && video.error.message,
            decoder: debug.decoder.reader.videoDecoderName,
            hardware: debug.decoder.reader.videoHardwareAccelerated,
            frames: quality.totalVideoFrames,
            dropped: quality.droppedVideoFrames,
            decoded: debug.decoder.reader.videoNumSamplesOutputTotal,
          };
        } finally {
          video.pause();
          video.removeAttribute("src");
          video.load();
          video.remove();
        }
      });
      info(`${file}: ${JSON.stringify(result)}`);
      ok(!result.error, `${file} has no media decode error`);
      Assert.greater(result.frames, 20, `${file} presents video frames`);
      Assert.greater(result.decoded, 20, `${file} decodes video frames`);
      if (expectHardware) {
        ok(result.hardware, `${file} uses actual hardware decoding`);
        ok(
          result.decoder.includes("GPU remote"),
          `${file} decodes in the GPU process`
        );
      }
    });
  }
});
