/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

#include <windows.h>
#include <d3d11_1.h>
#include <d3d11sdklayers.h>
#include <dxgi1_2.h>
#include <wrl/client.h>
#include <cstdio>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>

#include "browser/app/winlauncher/WindowsKernelCompatibility.h"
#include "gfx/layers/d3d11/SharedTextureCreation.h"

using Microsoft::WRL::ComPtr;

static std::string Quoted(const std::string& aText) {
  std::string out = "\"";
  for (unsigned char ch : aText) {
    if (ch == '"' || ch == '\\') {
      out += '\\';
      out += ch;
    } else if (ch < 32) {
      char escape[7];
      snprintf(escape, sizeof(escape), "\\u%04x", ch);
      out += escape;
    } else {
      out += ch;
    }
  }
  return out + '"';
}

static std::string Utf8(const wchar_t* aText) {
  int length = ::WideCharToMultiByte(CP_UTF8, 0, aText, -1, nullptr, 0, nullptr,
                                     nullptr);
  std::string result(length ? length : 1, '\0');
  if (length) {
    ::WideCharToMultiByte(CP_UTF8, 0, aText, -1, result.data(), length, nullptr,
                          nullptr);
    result.pop_back();
  }
  return result;
}

static std::string Hex(ULONG aValue) {
  char value[11];
  snprintf(value, sizeof(value), "0x%08lx", aValue);
  return Quoted(value);
}

static HRESULT CreateDevice(IDXGIAdapter1* aAdapter, D3D_DRIVER_TYPE aType,
                            UINT aFlags, ComPtr<ID3D11Device>& aDevice,
                            ComPtr<ID3D11DeviceContext>& aContext) {
  const D3D_FEATURE_LEVEL levels[] = {
      D3D_FEATURE_LEVEL_11_1, D3D_FEATURE_LEVEL_11_0, D3D_FEATURE_LEVEL_10_1,
      D3D_FEATURE_LEVEL_10_0};
  return ::D3D11CreateDevice(aAdapter, aType, nullptr, aFlags, levels,
                             ARRAYSIZE(levels), D3D11_SDK_VERSION, &aDevice,
                             nullptr, &aContext);
}

static HRESULT WaitForWrites(ID3D11Device* aDevice,
                             ID3D11DeviceContext* aContext) {
  D3D11_QUERY_DESC desc = {D3D11_QUERY_EVENT, 0};
  ComPtr<ID3D11Query> query;
  HRESULT hr = aDevice->CreateQuery(&desc, &query);
  if (FAILED(hr)) {
    return hr;
  }
  aContext->End(query.Get());
  aContext->Flush();
  const auto start = ::GetTickCount64();
  while ((hr = aContext->GetData(query.Get(), nullptr, 0, 0)) == S_FALSE) {
    if (::GetTickCount64() - start > 3000) {
      return HRESULT_FROM_WIN32(ERROR_TIMEOUT);
    }
    ::Sleep(1);
  }
  return hr;
}

static HRESULT Readback(ID3D11Device* aProducer,
                        ID3D11DeviceContext* aProducerContext,
                        ID3D11Device* aConsumer,
                        ID3D11DeviceContext* aConsumerContext,
                        ID3D11Texture2D* aTexture,
                        const D3D11_TEXTURE2D_DESC& aDesc, std::string& aStage,
                        bool& aPixelsMatch) {
  const bool nv12 = aDesc.Format == DXGI_FORMAT_NV12;
  const UINT pitch = aDesc.Width * (nv12 ? 1 : 4);
  const UINT rows = nv12 ? aDesc.Height * 3 / 2 : aDesc.Height;
  std::vector<BYTE> pixels(size_t(pitch) * rows, 96);
  if (nv12) {
    memset(pixels.data() + size_t(pitch) * aDesc.Height, 128,
           size_t(pitch) * aDesc.Height / 2);
  }
  ComPtr<IDXGIKeyedMutex> producerMutex;
  aTexture->QueryInterface(IID_PPV_ARGS(&producerMutex));
  HRESULT hr = S_OK;
  if (producerMutex) {
    aStage = "producer AcquireSync";
    hr = producerMutex->AcquireSync(0, 3000);
    if (hr != S_OK) {
      return hr;
    }
  }
  aProducerContext->UpdateSubresource(aTexture, 0, nullptr, pixels.data(),
                                      pitch, 0);
  if (producerMutex) {
    aStage = "producer ReleaseSync";
    hr = producerMutex->ReleaseSync(0);
  } else {
    aStage = "producer CPU event wait";
    hr = WaitForWrites(aProducer, aProducerContext);
  }
  if (hr != S_OK) {
    return hr;
  }

  ComPtr<ID3D11Texture2D> shared;
  if (aDesc.MiscFlags & D3D11_RESOURCE_MISC_SHARED_NTHANDLE) {
    ComPtr<IDXGIResource1> resource;
    aStage = "IDXGIResource1";
    hr = aTexture->QueryInterface(IID_PPV_ARGS(&resource));
    if (FAILED(hr)) {
      return hr;
    }
    HANDLE handle = nullptr;
    aStage = "CreateSharedHandle";
    hr = resource->CreateSharedHandle(
        nullptr, DXGI_SHARED_RESOURCE_READ | DXGI_SHARED_RESOURCE_WRITE,
        nullptr, &handle);
    if (FAILED(hr)) {
      return hr;
    }
    ComPtr<ID3D11Device1> device1;
    aStage = "consumer ID3D11Device1";
    hr = aConsumer->QueryInterface(IID_PPV_ARGS(&device1));
    if (SUCCEEDED(hr)) {
      aStage = "OpenSharedResource1";
      hr = device1->OpenSharedResource1(handle, IID_PPV_ARGS(&shared));
    }
    ::CloseHandle(handle);
  } else if (aDesc.MiscFlags & D3D11_RESOURCE_MISC_SHARED) {
    ComPtr<IDXGIResource> resource;
    aStage = "IDXGIResource";
    hr = aTexture->QueryInterface(IID_PPV_ARGS(&resource));
    if (FAILED(hr)) {
      return hr;
    }
    HANDLE handle = nullptr;
    aStage = "GetSharedHandle";
    hr = resource->GetSharedHandle(&handle);
    if (SUCCEEDED(hr)) {
      aStage = "OpenSharedResource";
      hr = aConsumer->OpenSharedResource(handle, IID_PPV_ARGS(&shared));
    }
  } else {
    shared = aTexture;
    aConsumer = aProducer;
    aConsumerContext = aProducerContext;
  }
  if (FAILED(hr)) {
    return hr;
  }
  ComPtr<IDXGIKeyedMutex> consumerMutex;
  if (producerMutex) {
    aStage = "consumer IDXGIKeyedMutex";
    hr = shared.As(&consumerMutex);
    if (FAILED(hr)) {
      return hr;
    }
    aStage = "consumer AcquireSync";
    hr = consumerMutex->AcquireSync(0, 3000);
    if (hr != S_OK) {
      return hr;
    }
  }
  D3D11_TEXTURE2D_DESC stagingDesc = aDesc;
  stagingDesc.BindFlags = 0;
  stagingDesc.MiscFlags = 0;
  stagingDesc.Usage = D3D11_USAGE_STAGING;
  stagingDesc.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
  ComPtr<ID3D11Texture2D> staging;
  aStage = "Create staging texture";
  hr = aConsumer->CreateTexture2D(&stagingDesc, nullptr, &staging);
  if (SUCCEEDED(hr)) {
    aConsumerContext->CopyResource(staging.Get(), shared.Get());
    D3D11_MAPPED_SUBRESOURCE mapped = {};
    aStage = "Map staging texture";
    hr = aConsumerContext->Map(staging.Get(), 0, D3D11_MAP_READ, 0, &mapped);
    if (SUCCEEDED(hr)) {
      aPixelsMatch = true;
      for (UINT y = 0; y < rows && aPixelsMatch; ++y) {
        aPixelsMatch = !memcmp(static_cast<const BYTE*>(mapped.pData) +
                                   size_t(y) * mapped.RowPitch,
                               pixels.data() + size_t(y) * pitch, pitch);
      }
      aConsumerContext->Unmap(staging.Get(), 0);
      aStage = aPixelsMatch ? "complete" : "pixel mismatch";
      if (!aPixelsMatch) {
        hr = E_FAIL;
      }
    }
  }
  if (consumerMutex) {
    HRESULT release = consumerMutex->ReleaseSync(0);
    if (SUCCEEDED(hr) && FAILED(release)) {
      aStage = "consumer ReleaseSync";
      hr = release;
    }
  }
  return hr;
}

static std::string DebugMessages(ID3D11InfoQueue* aQueue) {
  std::ostringstream out;
  out << '[';
  if (aQueue) {
    UINT64 count = aQueue->GetNumStoredMessagesAllowedByRetrievalFilter();
    for (UINT64 i = 0; i < count && i < 32; ++i) {
      SIZE_T size = 0;
      if (FAILED(aQueue->GetMessage(i, nullptr, &size)) || size > 65536) {
        continue;
      }
      std::vector<BYTE> data(size);
      auto* message = reinterpret_cast<D3D11_MESSAGE*>(data.data());
      if (SUCCEEDED(aQueue->GetMessage(i, message, &size))) {
        if (out.tellp() > 1) {
          out << ',';
        }
        out << "{\"id\":" << message->ID
            << ",\"severity\":" << message->Severity
            << ",\"text\":" << Quoted(message->pDescription) << '}';
      }
    }
  }
  out << ']';
  return out.str();
}

static bool ProbeDevice(std::ostream& aOut, IDXGIAdapter1* aAdapter,
                        D3D_DRIVER_TYPE aType, UINT aFlags) {
  ComPtr<ID3D11Device> producer;
  ComPtr<ID3D11DeviceContext> producerContext;
  HRESULT hr = CreateDevice(aAdapter, aType, aFlags, producer, producerContext);
  ComPtr<ID3D11Device> debugDevice;
  ComPtr<ID3D11DeviceContext> debugContext;
  HRESULT debugHR =
      CreateDevice(aAdapter, aType, aFlags | D3D11_CREATE_DEVICE_DEBUG,
                   debugDevice, debugContext);
  aOut << "{\"requestedFlags\":" << aFlags
       << ",\"debugDeviceHR\":" << Hex(debugHR)
       << ",\"createDeviceHR\":" << Hex(hr);
  if (FAILED(hr)) {
    aOut << '}';
    return false;
  }
  ComPtr<ID3D11Device> consumer;
  ComPtr<ID3D11DeviceContext> consumerContext;
  hr = CreateDevice(aAdapter, aType, aFlags, consumer, consumerContext);
  aOut << ",\"consumerDeviceHR\":" << Hex(hr)
       << ",\"actualFlags\":" << producer->GetCreationFlags()
       << ",\"featureLevel\":" << producer->GetFeatureLevel();
  if (FAILED(hr)) {
    aOut << '}';
    return true;
  }
  ComPtr<ID3D11InfoQueue> queue;
  if (debugDevice) {
    debugDevice.As(&queue);
  }
  aOut << ",\"debugLayer\":" << (queue ? "true" : "false") << ",\"cases\":[";
  bool first = true;
  const UINT dimensions[][2] = {{1920, 1080}, {854, 480}, {132, 132}};
  for (auto format : {DXGI_FORMAT_NV12, DXGI_FORMAT_B8G8R8A8_UNORM}) {
    for (const auto& size : dimensions) {
      for (UINT misc : {0u, 2u, 0x802u, 0x900u}) {
        if (!first) {
          aOut << ',';
        }
        first = false;
        if (queue) {
          queue->ClearStoredMessages();
        }
        D3D11_TEXTURE2D_DESC desc = {};
        desc.Width = size[0];
        desc.Height = size[1];
        desc.MipLevels = 1;
        desc.ArraySize = 1;
        desc.Format = format;
        desc.SampleDesc.Count = 1;
        desc.Usage = D3D11_USAGE_DEFAULT;
        desc.BindFlags = D3D11_BIND_SHADER_RESOURCE | D3D11_BIND_RENDER_TARGET;
        desc.MiscFlags = misc;
        ComPtr<ID3D11Texture2D> texture;
        HRESULT validation = producer->CreateTexture2D(&desc, nullptr, nullptr);
        HRESULT created = producer->CreateTexture2D(&desc, nullptr, &texture);
        ComPtr<ID3D11Texture2D> debugTexture;
        HRESULT debugCreated = debugDevice ? debugDevice->CreateTexture2D(
                                                 &desc, nullptr, &debugTexture)
                                           : debugHR;
        aOut << "{\"width\":" << desc.Width << ",\"height\":" << desc.Height
             << ",\"format\":" << desc.Format
             << ",\"bindFlags\":" << desc.BindFlags
             << ",\"miscFlags\":" << desc.MiscFlags
             << ",\"usage\":0,\"cpuAccess\":0,\"mips\":1,\"array\":1,"
                "\"sampleCount\":1,\"sampleQuality\":0,\"validationHR\":"
             << Hex(validation) << ",\"createTextureHR\":" << Hex(created)
             << ",\"debugCreateTextureHR\":" << Hex(debugCreated);
        if (SUCCEEDED(created)) {
          bool match = false;
          std::string stage;
          hr = Readback(producer.Get(), producerContext.Get(), consumer.Get(),
                        consumerContext.Get(), texture.Get(), desc, stage,
                        match);
          aOut << ",\"interopHR\":" << Hex(hr) << ",\"stage\":" << Quoted(stage)
               << ",\"pixelsMatch\":" << (match ? "true" : "false");
        }
        if (misc == 0x802) {
          D3D11_TEXTURE2D_DESC fallbackDesc = desc;
          ComPtr<ID3D11Texture2D> fallbackTexture;
          bool retried = false;
          HRESULT fallbackHR =
              mozilla::layers::CreateSharedVideoTextureWithFallback(
                  fallbackDesc,
                  [&](const D3D11_TEXTURE2D_DESC& aDesc) {
                    fallbackTexture.Reset();
                    return producer->CreateTexture2D(&aDesc, nullptr,
                                                     &fallbackTexture);
                  },
                  retried);
          aOut << ",\"productionFallback\":{\"createTextureHR\":"
               << Hex(fallbackHR)
               << ",\"retriedWithKeyedMutex\":" << (retried ? "true" : "false")
               << ",\"actualMiscFlags\":" << fallbackDesc.MiscFlags;
          if (SUCCEEDED(fallbackHR)) {
            std::string stage;
            bool match = false;
            HRESULT copied =
                Readback(producer.Get(), producerContext.Get(), consumer.Get(),
                         consumerContext.Get(), fallbackTexture.Get(),
                         fallbackDesc, stage, match);
            aOut << ",\"interopHR\":" << Hex(copied)
                 << ",\"stage\":" << Quoted(stage)
                 << ",\"pixelsMatch\":" << (match ? "true" : "false");
          }
          aOut << '}';
        }
        aOut << ",\"deviceRemovedHR\":"
             << Hex(producer->GetDeviceRemovedReason())
             << ",\"debugMessages\":" << DebugMessages(queue.Get()) << '}';
      }
    }
  }
  aOut << "]}";
  return true;
}

int wmain(int argc, wchar_t** argv) {
  if (argc < 2 || argc > 3) {
    fputs("Usage: OrangeFoxD3D11Probe.exe output.json [--include-warp]\n",
          stderr);
    return 1;
  }
  const bool includeWarp = argc == 3 && !wcscmp(argv[2], L"--include-warp");
  if (argc == 3 && !includeWarp) {
    return 1;
  }
  std::ofstream out(argv[1], std::ios::binary);
  if (!out) {
    return 1;
  }
  if (const auto* module = mozilla::windowscompat::FindActiveExtendedKernel()) {
    out << "{\"schema\":1,\"status\":\"blocked-extended-kernel\",\"runtime\":"
        << Quoted(Utf8(module)) << '}';
    fputs(
        "Second System is active. Use Second System Config > Disable Second "
        "System for OrangeFoxD3D11Probe.exe, then retry.\n",
        stderr);
    return ERROR_NOT_SUPPORTED;
  }
  OSVERSIONINFOW version = {};
  version.dwOSVersionInfoSize = sizeof(version);
  auto rtlGetVersion = reinterpret_cast<LONG(WINAPI*)(OSVERSIONINFOW*)>(
      ::GetProcAddress(::GetModuleHandleW(L"ntdll.dll"), "RtlGetVersion"));
  const bool haveVersion = rtlGetVersion && rtlGetVersion(&version) == 0;
  out << "{\"schema\":1,\"tool\":\"OrangeFox D3D11 descriptor probe\","
         "\"versionAvailable\":"
      << (haveVersion ? "true" : "false")
      << ",\"windowsMajor\":" << version.dwMajorVersion
      << ",\"windowsMinor\":" << version.dwMinorVersion
      << ",\"windowsBuild\":" << version.dwBuildNumber;
  ComPtr<IDXGIFactory1> factory;
  HRESULT hr = ::CreateDXGIFactory1(IID_PPV_ARGS(&factory));
  out << ",\"factoryHR\":" << Hex(hr) << ",\"adapters\":[";
  bool first = true;
  bool anyDevice = false;
  if (SUCCEEDED(hr)) {
    for (UINT index = 0;; ++index) {
      ComPtr<IDXGIAdapter1> adapter;
      if (factory->EnumAdapters1(index, &adapter) == DXGI_ERROR_NOT_FOUND) {
        break;
      }
      if (!adapter) {
        break;
      }
      DXGI_ADAPTER_DESC1 desc = {};
      if (FAILED(adapter->GetDesc1(&desc)) ||
          (desc.Flags & DXGI_ADAPTER_FLAG_SOFTWARE)) {
        continue;
      }
      if (!first) {
        out << ',';
      }
      first = false;
      out << "{\"name\":" << Quoted(Utf8(desc.Description))
          << ",\"vendorId\":" << desc.VendorId
          << ",\"deviceId\":" << desc.DeviceId
          << ",\"luidHigh\":" << desc.AdapterLuid.HighPart
          << ",\"luidLow\":" << desc.AdapterLuid.LowPart
          << ",\"warp\":false,\"deviceConfigurations\":[";
      bool firstConfig = true;
      for (
          UINT flags :
          {UINT(D3D11_CREATE_DEVICE_BGRA_SUPPORT),
           UINT(
               D3D11_CREATE_DEVICE_VIDEO_SUPPORT |
               D3D11_CREATE_DEVICE_PREVENT_INTERNAL_THREADING_OPTIMIZATIONS)}) {
        if (!firstConfig) {
          out << ',';
        }
        firstConfig = false;
        anyDevice |=
            ProbeDevice(out, adapter.Get(), D3D_DRIVER_TYPE_UNKNOWN, flags);
      }
      out << "]}";
    }
  }
  if (includeWarp) {
    if (!first) {
      out << ',';
    }
    out << "{\"name\":\"WARP control\",\"warp\":true,"
           "\"deviceConfigurations\":[";
    anyDevice |= ProbeDevice(out, nullptr, D3D_DRIVER_TYPE_WARP,
                             D3D11_CREATE_DEVICE_BGRA_SUPPORT);
    out << "]}";
  }
  out << "],\"status\":" << Quoted(anyDevice ? "complete" : "no-device") << '}';
  out.close();
  if (!out) {
    return 1;
  }
  puts(
      "D3D11 descriptor probe completed. JSON saved. Browser settings "
      "unchanged.");
  return anyDevice ? 0 : 2;
}
