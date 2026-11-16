/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "mozilla/Futex.h"

#include <windows.h>

#include "WindowsAddressWait.h"

namespace mozilla {

struct AddressWaitFunctions {
  decltype(&::WaitOnAddress) wait;
  decltype(&::WakeByAddressSingle) wake;
  decltype(&::WakeByAddressAll) wakeAll;

  explicit operator bool() const { return wait && wake && wakeAll; }
};

static const AddressWaitFunctions& NativeAddressWait() {
  static const AddressWaitFunctions functions = [] {
    HMODULE module = GetModuleHandleW(L"kernelbase.dll");
    return AddressWaitFunctions{
        reinterpret_cast<decltype(&::WaitOnAddress)>(
            GetProcAddress(module, "WaitOnAddress")),
        reinterpret_cast<decltype(&::WakeByAddressSingle)>(
            GetProcAddress(module, "WakeByAddressSingle")),
        reinterpret_cast<decltype(&::WakeByAddressAll)>(
            GetProcAddress(module, "WakeByAddressAll"))};
  }();
  return functions;
}

static DWORD ConvertTimeout(const TimeDuration* aTimeout) {
  if (!aTimeout || *aTimeout == TimeDuration::Forever()) {
    return INFINITE;
  }
  double msecd = aTimeout->ToMilliseconds();
  if (msecd < 0.0) {
    return 0;
  }
  if (msecd > UINT32_MAX) {
    return INFINITE;
  }
  DWORD msec = static_cast<DWORD>(msecd);
  // Round sub-millisecond waits up to 1ms (bug 1437167 comment 6).
  if (msec == 0 && !aTimeout->IsZero()) {
    msec = 1;
  }
  return msec;
}

template <typename T>
bool FutexImpl<T>::wait(T aExpected, const TimeDuration* aTimeout) {
  const auto& functions = NativeAddressWait();
  if (functions) {
    return functions.wait(reinterpret_cast<volatile void*>(&mValue), &aExpected,
                          sizeof(aExpected), ConvertTimeout(aTimeout));
  }
  return detail::WindowsAddressWait::Wait(
      reinterpret_cast<volatile void*>(&mValue), &aExpected, sizeof(aExpected),
      ConvertTimeout(aTimeout));
}

template <typename T>
void FutexImpl<T>::wake() {
  const auto& functions = NativeAddressWait();
  if (functions) {
    functions.wake(reinterpret_cast<void*>(&mValue));
    return;
  }
  detail::WindowsAddressWait::Wake(reinterpret_cast<void*>(&mValue));
}

template <typename T>
void FutexImpl<T>::wakeAll() {
  const auto& functions = NativeAddressWait();
  if (functions) {
    functions.wakeAll(reinterpret_cast<void*>(&mValue));
    return;
  }
  detail::WindowsAddressWait::Wake(reinterpret_cast<void*>(&mValue));
}

template struct FutexImpl<uint32_t>;
template struct FutexImpl<uint8_t>;

}  // namespace mozilla
