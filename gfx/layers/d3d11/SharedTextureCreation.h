/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef mozilla_layers_SharedTextureCreation_h
#define mozilla_layers_SharedTextureCreation_h

#include <d3d11.h>

namespace mozilla::layers {

template <typename CreateTexture>
HRESULT CreateSharedVideoTextureWithFallback(D3D11_TEXTURE2D_DESC& aDesc,
                                             CreateTexture&& aCreateTexture,
                                             bool& aRetriedWithKeyedMutex) {
  aRetriedWithKeyedMutex = false;
  HRESULT hr = aCreateTexture(aDesc);
  if (hr != E_INVALIDARG ||
      aDesc.MiscFlags !=
          (D3D11_RESOURCE_MISC_SHARED_NTHANDLE | D3D11_RESOURCE_MISC_SHARED)) {
    return hr;
  }
  aRetriedWithKeyedMutex = true;
  aDesc.MiscFlags = D3D11_RESOURCE_MISC_SHARED_NTHANDLE |
                    D3D11_RESOURCE_MISC_SHARED_KEYEDMUTEX;
  return aCreateTexture(aDesc);
}

}  // namespace mozilla::layers

#endif
