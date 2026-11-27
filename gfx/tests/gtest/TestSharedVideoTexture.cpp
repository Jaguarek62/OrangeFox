/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

#include <d3d11_1.h>
#include <wrl/client.h>

#include "d3d11/SharedTextureCreation.h"
#include "gtest/gtest.h"
#include "mozilla/UniquePtr.h"
#include "mozilla/layers/TextureD3D11.h"

using Microsoft::WRL::ComPtr;
using namespace mozilla;
using namespace mozilla::layers;

static D3D11_TEXTURE2D_DESC VideoDescription() {
  D3D11_TEXTURE2D_DESC desc = {};
  desc.Width = 132;
  desc.Height = 132;
  desc.ArraySize = 1;
  desc.MipLevels = 1;
  desc.Format = DXGI_FORMAT_B8G8R8A8_UNORM;
  desc.SampleDesc.Count = 1;
  desc.BindFlags = D3D11_BIND_SHADER_RESOURCE | D3D11_BIND_RENDER_TARGET;
  desc.MiscFlags =
      D3D11_RESOURCE_MISC_SHARED_NTHANDLE | D3D11_RESOURCE_MISC_SHARED;
  return desc;
}

TEST(SharedVideoTexture, RetryInvalidManualSharingOnRealDevice)
{
  ComPtr<ID3D11Device> device;
  ASSERT_EQ(S_OK, D3D11CreateDevice(nullptr, D3D_DRIVER_TYPE_WARP, nullptr, 0,
                                    nullptr, 0, D3D11_SDK_VERSION, &device,
                                    nullptr, nullptr));
  auto desc = VideoDescription();
  ComPtr<ID3D11Texture2D> texture;
  unsigned calls = 0;
  bool retried = false;
  HRESULT hr = CreateSharedVideoTextureWithFallback(
      desc,
      [&](const D3D11_TEXTURE2D_DESC& aDesc) -> HRESULT {
        if (++calls == 1) {
          return E_INVALIDARG;
        }
        return device->CreateTexture2D(&aDesc, nullptr, &texture);
      },
      retried);
  ASSERT_EQ(S_OK, hr);
  EXPECT_EQ(2u, calls);
  EXPECT_TRUE(retried);
  EXPECT_EQ(UINT(D3D11_RESOURCE_MISC_SHARED_NTHANDLE |
                 D3D11_RESOURCE_MISC_SHARED_KEYEDMUTEX),
            desc.MiscFlags);
  EXPECT_EQ(UINT(D3D11_BIND_RENDER_TARGET | D3D11_BIND_SHADER_RESOURCE),
            desc.BindFlags);
  ComPtr<IDXGIKeyedMutex> mutex;
  ASSERT_EQ(S_OK, texture.As(&mutex));
  ASSERT_EQ(S_OK, mutex->AcquireSync(0, 0));
  ASSERT_EQ(S_OK, mutex->ReleaseSync(0));
}

TEST(SharedVideoTexture, PreserveSuccessAndUnrelatedFailures)
{
  for (HRESULT result :
       {S_OK, E_OUTOFMEMORY, E_FAIL, HRESULT(DXGI_ERROR_DEVICE_REMOVED)}) {
    auto desc = VideoDescription();
    unsigned calls = 0;
    bool retried = true;
    EXPECT_EQ(result, CreateSharedVideoTextureWithFallback(
                          desc,
                          [&](const D3D11_TEXTURE2D_DESC&) {
                            ++calls;
                            return result;
                          },
                          retried));
    EXPECT_EQ(1u, calls);
    EXPECT_FALSE(retried);
    EXPECT_EQ(VideoDescription().MiscFlags, desc.MiscFlags);
  }
}

TEST(SharedVideoTexture, DoNotRetryOtherDescriptors)
{
  for (UINT misc : {0u, 2u, 0x900u}) {
    auto desc = VideoDescription();
    desc.MiscFlags = misc;
    unsigned calls = 0;
    bool retried = false;
    EXPECT_EQ(E_INVALIDARG, CreateSharedVideoTextureWithFallback(
                                desc,
                                [&](const D3D11_TEXTURE2D_DESC&) {
                                  ++calls;
                                  return E_INVALIDARG;
                                },
                                retried));
    EXPECT_EQ(1u, calls);
    EXPECT_FALSE(retried);
    EXPECT_EQ(misc, desc.MiscFlags);
  }
}

TEST(SharedVideoTexture, CachedVideoAllocationPreservesMutexContract)
{
  ComPtr<ID3D11Device> device;
  ASSERT_EQ(S_OK, D3D11CreateDevice(nullptr, D3D_DRIVER_TYPE_WARP, nullptr, 0,
                                    nullptr, 0, D3D11_SDK_VERSION, &device,
                                    nullptr, nullptr));
  UniquePtr<D3D11TextureData> data(D3D11TextureData::CreateForVideo(
      gfx::IntSize(132, 132), gfx::SurfaceFormat::B8G8R8A8,
      USE_D3D11_KEYED_MUTEX, device.Get()));
  ASSERT_TRUE(data);
  EXPECT_TRUE(data->mHasKeyedMutex);
  EXPECT_FALSE(data->mFencesHolderId.isSome());
  EXPECT_EQ(USE_D3D11_KEYED_MUTEX, data->GetTextureAllocationFlags());
  ASSERT_TRUE(data->Lock(OpenMode::OPEN_WRITE));

  ComPtr<IDXGIResource1> resource;
  ASSERT_EQ(S_OK,
            data->GetD3D11Texture()->QueryInterface(IID_PPV_ARGS(&resource)));
  HANDLE handle = nullptr;
  ASSERT_EQ(S_OK,
            resource->CreateSharedHandle(
                nullptr, DXGI_SHARED_RESOURCE_READ | DXGI_SHARED_RESOURCE_WRITE,
                nullptr, &handle));
  ComPtr<ID3D11Device> consumer;
  ASSERT_EQ(S_OK, D3D11CreateDevice(nullptr, D3D_DRIVER_TYPE_WARP, nullptr, 0,
                                    nullptr, 0, D3D11_SDK_VERSION, &consumer,
                                    nullptr, nullptr));
  ComPtr<ID3D11Device1> consumer1;
  ASSERT_EQ(S_OK, consumer.As(&consumer1));
  ComPtr<ID3D11Texture2D> shared;
  HRESULT opened =
      consumer1->OpenSharedResource1(handle, IID_PPV_ARGS(&shared));
  CloseHandle(handle);
  ASSERT_EQ(S_OK, opened);
  ComPtr<IDXGIKeyedMutex> mutex;
  ASSERT_EQ(S_OK, shared.As(&mutex));
  EXPECT_EQ(HRESULT(WAIT_TIMEOUT), mutex->AcquireSync(0, 0));
  data->Unlock();
  ASSERT_EQ(S_OK, mutex->AcquireSync(0, 1000));
  EXPECT_EQ(S_OK, mutex->ReleaseSync(0));
}
