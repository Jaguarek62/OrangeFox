/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include <d3d11_1.h>

#include <array>
#include <vector>

#include "gtest/gtest.h"
#include "mozilla/layers/VideoProcessorD3D11.h"

namespace mozilla::layers {

class LegacyVideoProcessorAccess {
 public:
  static RefPtr<VideoProcessorD3D11> Create(ID3D11Device* aDevice) {
    RefPtr<ID3D11DeviceContext> context;
    aDevice->GetImmediateContext(getter_AddRefs(context));
    RefPtr<ID3D11VideoDevice> videoDevice;
    RefPtr<ID3D11VideoContext> videoContext;
    if (FAILED(aDevice->QueryInterface(
            static_cast<ID3D11VideoDevice**>(getter_AddRefs(videoDevice)))) ||
        FAILED(context->QueryInterface(
            static_cast<ID3D11VideoContext**>(getter_AddRefs(videoContext))))) {
      return nullptr;
    }
    return new VideoProcessorD3D11(aDevice, context, videoDevice, videoContext,
                                   nullptr);
  }
  static bool SupportsNominalRange(VideoProcessorD3D11* aProcessor) {
    return aProcessor->mLegacyDeviceCaps &
           D3D11_VIDEO_PROCESSOR_DEVICE_CAPS_NOMINAL_RANGE;
  }

  static void DisableNominalRange(VideoProcessorD3D11* aProcessor) {
    aProcessor->mLegacyDeviceCaps &=
        ~D3D11_VIDEO_PROCESSOR_DEVICE_CAPS_NOMINAL_RANGE;
  }
};

class VideoProcessorD3D11Test : public ::testing::Test {
 protected:
  void SetUp() override {
    static HMODULE module = LoadLibraryW(L"d3d11.dll");
    if (!module) {
      GTEST_SKIP() << "D3D11 runtime unavailable";
    }
    auto createDevice = reinterpret_cast<decltype(D3D11CreateDevice)*>(
        GetProcAddress(module, "D3D11CreateDevice"));
    if (!createDevice ||
        FAILED(createDevice(nullptr, D3D_DRIVER_TYPE_HARDWARE, nullptr,
                            D3D11_CREATE_DEVICE_VIDEO_SUPPORT, nullptr, 0,
                            D3D11_SDK_VERSION, getter_AddRefs(mDevice), nullptr,
                            getter_AddRefs(mContext)))) {
      GTEST_SKIP() << "Hardware D3D11 video device unavailable";
    }
    mLegacy = LegacyVideoProcessorAccess::Create(mDevice);
    if (!mLegacy) {
      GTEST_SKIP() << "ID3D11VideoDevice/ID3D11VideoContext unavailable";
    }
    ASSERT_FALSE(mLegacy->mVideoContext1);
    ASSERT_TRUE(SUCCEEDED(mLegacy->Init(gfx::IntSize(kSize, kSize))));
  }

  void CreateTextures(uint8_t aY, uint8_t aU, uint8_t aV) {
    std::vector<uint8_t> data(kSize * kSize * 3 / 2, aY);
    for (size_t i = kSize * kSize; i < data.size(); i += 2) {
      data[i] = aU;
      data[i + 1] = aV;
    }
    D3D11_TEXTURE2D_DESC input = {};
    input.Width = input.Height = kSize;
    input.MipLevels = input.ArraySize = input.SampleDesc.Count = 1;
    input.Format = DXGI_FORMAT_NV12;
    input.BindFlags = D3D11_BIND_DECODER;
    D3D11_SUBRESOURCE_DATA initial = {};
    initial.pSysMem = data.data();
    initial.SysMemPitch = kSize;
    ASSERT_TRUE(SUCCEEDED(
        mDevice->CreateTexture2D(&input, &initial, getter_AddRefs(mInput))));
    D3D11_TEXTURE2D_DESC output = input;
    output.Format = DXGI_FORMAT_B8G8R8A8_UNORM;
    output.BindFlags = D3D11_BIND_RENDER_TARGET | D3D11_BIND_SHADER_RESOURCE;
    ASSERT_TRUE(SUCCEEDED(
        mDevice->CreateTexture2D(&output, nullptr, getter_AddRefs(mOutput))));
  }

  void ExpectPixel(const std::array<uint8_t, 3>& aRGB) {
    D3D11_TEXTURE2D_DESC staging = {};
    mOutput->GetDesc(&staging);
    staging.Usage = D3D11_USAGE_STAGING;
    staging.BindFlags = 0;
    staging.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
    RefPtr<ID3D11Texture2D> readback;
    ASSERT_TRUE(SUCCEEDED(
        mDevice->CreateTexture2D(&staging, nullptr, getter_AddRefs(readback))));
    mContext->CopyResource(readback, mOutput);
    D3D11_MAPPED_SUBRESOURCE mapped = {};
    ASSERT_TRUE(
        SUCCEEDED(mContext->Map(readback, 0, D3D11_MAP_READ, 0, &mapped)));
    const auto* pixel = static_cast<const uint8_t*>(mapped.pData) +
                        (kSize / 2) * mapped.RowPitch + (kSize / 2) * 4;
    EXPECT_NEAR(pixel[2], aRGB[0], 4);
    EXPECT_NEAR(pixel[1], aRGB[1], 4);
    EXPECT_NEAR(pixel[0], aRGB[2], 4);
    mContext->Unmap(readback, 0);
  }

  static constexpr UINT kSize = 64;
  RefPtr<ID3D11Device> mDevice;
  RefPtr<ID3D11DeviceContext> mContext;
  RefPtr<VideoProcessorD3D11> mLegacy;
  RefPtr<ID3D11Texture2D> mInput;
  RefPtr<ID3D11Texture2D> mOutput;
};

TEST_F(VideoProcessorD3D11Test, LegacyBT709LimitedRange) {
  struct Sample {
    uint8_t y, u, v;
    std::array<uint8_t, 3> rgb;
  };
  const Sample samples[] = {{16, 128, 128, {0, 0, 0}},
                            {235, 128, 128, {255, 255, 255}},
                            {63, 102, 240, {255, 0, 0}}};
  for (const auto& sample : samples) {
    CreateTextures(sample.y, sample.u, sample.v);
    ASSERT_FALSE(HasFatalFailure());
    VideoProcessorD3D11::InputTextureInfo info(
        gfx::ColorSpace2::BT709, gfx::ColorRange::LIMITED,
        gfx::TransferFunction::BT709, 0, mInput);
    ASSERT_TRUE(mLegacy->CallVideoProcessorBlt(info, mOutput));
    ExpectPixel(sample.rgb);
  }
}

TEST_F(VideoProcessorD3D11Test, LegacyBT601LimitedRange) {
  CreateTextures(81, 90, 240);
  ASSERT_FALSE(HasFatalFailure());
  VideoProcessorD3D11::InputTextureInfo info(
      gfx::ColorSpace2::BT601_525, gfx::ColorRange::LIMITED,
      gfx::TransferFunction::BT709, 0, mInput);
  ASSERT_TRUE(mLegacy->CallVideoProcessorBlt(info, mOutput));
  ExpectPixel({255, 0, 0});
}

TEST_F(VideoProcessorD3D11Test, LegacyRejectsUnsupportedColorimetry) {
  CreateTextures(63, 102, 240);
  ASSERT_FALSE(HasFatalFailure());
  VideoProcessorD3D11::InputTextureInfo hdr(
      gfx::ColorSpace2::BT2020, gfx::ColorRange::LIMITED,
      gfx::TransferFunction::PQ, 0, mInput);
  EXPECT_FALSE(mLegacy->CallVideoProcessorBlt(hdr, mOutput));
  VideoProcessorD3D11::InputTextureInfo wideGamut(
      gfx::ColorSpace2::BT2020, gfx::ColorRange::LIMITED,
      gfx::TransferFunction::BT709, 0, mInput);
  EXPECT_FALSE(mLegacy->CallVideoProcessorBlt(wideGamut, mOutput));
}

TEST_F(VideoProcessorD3D11Test, LegacyBT709FullRange) {
  if (!LegacyVideoProcessorAccess::SupportsNominalRange(mLegacy)) {
    GTEST_SKIP() << "Hardware does not support YUV nominal range selection";
  }
  for (const uint8_t y : {32, 224}) {
    CreateTextures(y, 128, 128);
    ASSERT_FALSE(HasFatalFailure());
    VideoProcessorD3D11::InputTextureInfo info(
        gfx::ColorSpace2::BT709, gfx::ColorRange::FULL,
        gfx::TransferFunction::BT709, 0, mInput);
    ASSERT_TRUE(mLegacy->CallVideoProcessorBlt(info, mOutput));
    ExpectPixel({y, y, y});
  }
}

TEST_F(VideoProcessorD3D11Test, LegacyFullRangeRequiresDeviceCapability) {
  LegacyVideoProcessorAccess::DisableNominalRange(mLegacy);
  CreateTextures(32, 128, 128);
  ASSERT_FALSE(HasFatalFailure());
  VideoProcessorD3D11::InputTextureInfo full(
      gfx::ColorSpace2::BT709, gfx::ColorRange::FULL,
      gfx::TransferFunction::BT709, 0, mInput);
  EXPECT_FALSE(mLegacy->CallVideoProcessorBlt(full, mOutput));
  VideoProcessorD3D11::InputTextureInfo limited(
      gfx::ColorSpace2::BT709, gfx::ColorRange::LIMITED,
      gfx::TransferFunction::BT709, 0, mInput);
  ASSERT_TRUE(mLegacy->CallVideoProcessorBlt(limited, mOutput));
  ExpectPixel({19, 19, 19});
}

TEST_F(VideoProcessorD3D11Test, NativeFactoryAndModernConversion) {
  RefPtr<VideoProcessorD3D11> processor = VideoProcessorD3D11::Create(mDevice);
  ASSERT_TRUE(processor);
  ASSERT_TRUE(SUCCEEDED(processor->Init(gfx::IntSize(kSize, kSize))));
  CreateTextures(63, 102, 240);
  ASSERT_FALSE(HasFatalFailure());
  VideoProcessorD3D11::InputTextureInfo info(
      gfx::ColorSpace2::BT709, gfx::ColorRange::LIMITED,
      gfx::TransferFunction::BT709, 0, mInput);
  ASSERT_TRUE(processor->CallVideoProcessorBlt(info, mOutput));
  ExpectPixel({255, 0, 0});
}

}  // namespace mozilla::layers
