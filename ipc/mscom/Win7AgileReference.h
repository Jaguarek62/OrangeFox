/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef mozilla_mscom_Win7AgileReference_h
#define mozilla_mscom_Win7AgileReference_h

#include <objbase.h>
#include <objidl.h>

namespace mozilla::mscom::detail {

class Win7AgileReference final : public IAgileReference {
 public:
  static HRESULT Create(REFIID aIid, IUnknown* aObject,
                        IAgileReference** aResult) {
    if (!aResult) {
      return E_POINTER;
    }
    *aResult = nullptr;
    if (!aObject) {
      return E_INVALIDARG;
    }
    auto* reference = new Win7AgileReference(aIid);
    HRESULT hr = CoCreateInstance(CLSID_StdGlobalInterfaceTable, nullptr,
                                  CLSCTX_INPROC_SERVER,
                                  IID_PPV_ARGS(&reference->mTable));
    if (SUCCEEDED(hr)) {
      hr = reference->mTable->RegisterInterfaceInGlobal(aObject, aIid,
                                                        &reference->mCookie);
    }
    if (FAILED(hr)) {
      reference->Release();
      return hr;
    }
    *aResult = reference;
    return S_OK;
  }

  HRESULT STDMETHODCALLTYPE QueryInterface(REFIID aIid,
                                           void** aResult) override {
    if (!aResult) {
      return E_POINTER;
    }
    *aResult = nullptr;
    if (aIid != __uuidof(IUnknown) && aIid != __uuidof(IAgileReference)) {
      return E_NOINTERFACE;
    }
    *aResult = static_cast<IAgileReference*>(this);
    AddRef();
    return S_OK;
  }

  ULONG STDMETHODCALLTYPE AddRef() override {
    return InterlockedIncrement(&mReferences);
  }

  ULONG STDMETHODCALLTYPE Release() override {
    ULONG references = InterlockedDecrement(&mReferences);
    if (!references) {
      delete this;
    }
    return references;
  }

  HRESULT STDMETHODCALLTYPE Resolve(REFIID aIid, void** aResult) override {
    if (!aResult) {
      return E_POINTER;
    }
    *aResult = nullptr;
    if (aIid == mIid) {
      return mTable->GetInterfaceFromGlobal(mCookie, aIid, aResult);
    }
    IUnknown* object = nullptr;
    HRESULT hr = mTable->GetInterfaceFromGlobal(
        mCookie, mIid, reinterpret_cast<void**>(&object));
    if (SUCCEEDED(hr)) {
      hr = object->QueryInterface(aIid, aResult);
      object->Release();
    }
    return hr;
  }

 private:
  explicit Win7AgileReference(REFIID aIid) : mIid(aIid) {}
  ~Win7AgileReference() {
    if (mCookie) {
      mTable->RevokeInterfaceFromGlobal(mCookie);
    }
    if (mTable) {
      mTable->Release();
    }
  }

  LONG mReferences = 1;
  IID mIid;
  IGlobalInterfaceTable* mTable = nullptr;
  DWORD mCookie = 0;
};

}  // namespace mozilla::mscom::detail

#endif
