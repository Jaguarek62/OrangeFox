/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/* globals arguments */

const duration = arguments[0];
const expectedSource = arguments[1];
const done = arguments[arguments.length - 1];

(async () => {
  if (document.documentURI !== expectedSource) {
    throw new Error("The controlled video fixture is not the current document");
  }
  const video = document.querySelector("video");
  if (!video) {
    throw new Error("The controlled document has no video element");
  }
  video.muted = true;
  video.loop = true;
  const snapshot = async () => {
    const quality = video.getVideoPlaybackQuality();
    const result = {
      currentTime: video.currentTime,
      width: video.videoWidth,
      height: video.videoHeight,
      readyState: video.readyState,
      frames: quality.totalVideoFrames,
      droppedFrames: quality.droppedVideoFrames,
      error: video.error && {
        code: video.error.code,
        message: video.error.message,
      },
    };
    try {
      const debug = await video.mozRequestDebugInfo();
      const reader = debug.decoder?.reader;
      result.decoder = reader?.videoDecoderName ?? null;
      result.hardware = reader?.videoHardwareAccelerated ?? null;
      result.decodedSamples = reader?.videoNumSamplesOutputTotal ?? null;
    } catch (error) {
      result.debugError = String(error);
    }
    return result;
  };
  let playError = null;
  const started = performance.now();
  try {
    await Promise.race([
      video.play(),
      new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("Playback did not start in 5 s")),
          5000
        )
      ),
    ]);
  } catch (error) {
    playError = String(error);
  }
  const initial = await snapshot();
  await new Promise(resolve => setTimeout(resolve, duration * 1000));
  const final = await snapshot();
  video.pause();
  done({
    elapsedMs: performance.now() - started,
    playError,
    initial,
    final,
    frameDelta: final.frames - initial.frames,
    droppedDelta: final.droppedFrames - initial.droppedFrames,
  });
})().catch(error => done({ testError: String(error) }));
