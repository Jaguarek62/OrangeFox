/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

#include <windows.h>
#include <mfapi.h>
#include <mfidl.h>
#include <mfreadwrite.h>
#include <wrl/client.h>
#include <algorithm>
#include <cstdio>
#include <cstring>

using Microsoft::WRL::ComPtr;

static void Check(HRESULT aResult) {
  if (FAILED(aResult)) {
    throw aResult;
  }
}

static void Configure(IMFMediaType* aType, const GUID& aSubtype) {
  Check(aType->SetGUID(MF_MT_MAJOR_TYPE, MFMediaType_Video));
  Check(aType->SetGUID(MF_MT_SUBTYPE, aSubtype));
  Check(aType->SetUINT32(MF_MT_INTERLACE_MODE, MFVideoInterlace_Progressive));
  Check(MFSetAttributeSize(aType, MF_MT_FRAME_SIZE, 1920, 1080));
  Check(MFSetAttributeRatio(aType, MF_MT_FRAME_RATE, 60, 1));
  Check(MFSetAttributeRatio(aType, MF_MT_PIXEL_ASPECT_RATIO, 1, 1));
}

int wmain(int argc, wchar_t** argv) {
  if (argc != 2 || GetFileAttributesW(argv[1]) != INVALID_FILE_ATTRIBUTES) {
    fputs("Supply a new output.mp4 path. Existing files are not overwritten.\n",
          stderr);
    return 1;
  }
  HRESULT initialized = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
  if (FAILED(initialized)) {
    return 1;
  }
  HRESULT started = MFStartup(MF_VERSION);
  if (FAILED(started)) {
    CoUninitialize();
    return 1;
  }
  int result = 0;
  try {
    ComPtr<IMFSinkWriter> writer;
    Check(MFCreateSinkWriterFromURL(argv[1], nullptr, nullptr, &writer));
    ComPtr<IMFMediaType> output;
    Check(MFCreateMediaType(&output));
    Configure(output.Get(), MFVideoFormat_H264);
    Check(output->SetUINT32(MF_MT_AVG_BITRATE, 5000000));
    Check(output->SetUINT32(MF_MT_MPEG2_PROFILE, 77));
    Check(output->SetUINT32(MF_MT_MPEG2_LEVEL, 42));
    DWORD stream = 0;
    Check(writer->AddStream(output.Get(), &stream));
    ComPtr<IMFMediaType> input;
    Check(MFCreateMediaType(&input));
    Configure(input.Get(), MFVideoFormat_NV12);
    Check(writer->SetInputMediaType(stream, input.Get(), nullptr));
    Check(writer->BeginWriting());
    constexpr DWORD bytes = 1920 * 1080 * 3 / 2;
    for (LONGLONG frame = 0; frame < 600; ++frame) {
      ComPtr<IMFMediaBuffer> buffer;
      Check(MFCreateMemoryBuffer(bytes, &buffer));
      BYTE* data = nullptr;
      Check(buffer->Lock(&data, nullptr, nullptr));
      memset(data, 64, 1920 * 1080);
      memset(data + 1920 * 1080, 128, 1920 * 1080 / 2);
      const int x = (frame * 4) % 1920;
      for (unsigned row = 0; row < 1080; ++row) {
        memset(data + row * 1920 + x, 224, std::min(64, 1920 - x));
      }
      Check(buffer->Unlock());
      Check(buffer->SetCurrentLength(bytes));
      ComPtr<IMFSample> sample;
      Check(MFCreateSample(&sample));
      Check(sample->AddBuffer(buffer.Get()));
      const LONGLONG start = frame * 10000000 / 60;
      const LONGLONG end = (frame + 1) * 10000000 / 60;
      Check(sample->SetSampleTime(start));
      Check(sample->SetSampleDuration(end - start));
      Check(writer->WriteSample(stream, sample.Get()));
    }
    Check(writer->Finalize());
    puts(
        "Generated own H.264 Main, level 4.2, 1920x1080, 60 fps, 10 s "
        "fixture.");
  } catch (HRESULT hr) {
    fprintf(stderr, "Fixture generation failed: 0x%08lx\n", ULONG(hr));
    DeleteFileW(argv[1]);
    result = 1;
  }
  MFShutdown();
  CoUninitialize();
  return result;
}
