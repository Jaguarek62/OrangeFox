/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef mozilla_WindowsAddressWait_h
#define mozilla_WindowsAddressWait_h

#include <windows.h>
#include <stdint.h>

namespace mozilla::detail {

class WindowsAddressWait {
  struct Bucket {
    SRWLOCK lock;
    CONDITION_VARIABLE condition;
  };

  static Bucket& ForAddress(const volatile void* aAddress) {
    static Bucket buckets[64]{};
    return buckets[(reinterpret_cast<uintptr_t>(aAddress) >> 3) % 64];
  }

 public:
  static BOOL Wait(volatile void* aAddress, const void* aExpected, SIZE_T aSize,
                   DWORD aTimeout) {
    if (!aAddress || !aExpected ||
        (aSize != 1 && aSize != 2 && aSize != 4 && aSize != 8)) {
      SetLastError(ERROR_INVALID_PARAMETER);
      return FALSE;
    }
    Bucket& bucket = ForAddress(aAddress);
    AcquireSRWLockExclusive(&bucket.lock);
    const volatile BYTE* value = static_cast<const volatile BYTE*>(aAddress);
    const BYTE* expected = static_cast<const BYTE*>(aExpected);
    for (SIZE_T i = 0; i < aSize; ++i) {
      if (value[i] != expected[i]) {
        ReleaseSRWLockExclusive(&bucket.lock);
        return TRUE;
      }
    }
    BOOL result =
        SleepConditionVariableSRW(&bucket.condition, &bucket.lock, aTimeout, 0);
    DWORD error = result ? ERROR_SUCCESS : GetLastError();
    ReleaseSRWLockExclusive(&bucket.lock);
    if (!result) {
      SetLastError(error);
    }
    return result;
  }

  static void Wake(void* aAddress) {
    Bucket& bucket = ForAddress(aAddress);
    AcquireSRWLockExclusive(&bucket.lock);
    // Bucket collisions can cause spurious wake-ups, which futexes permit.
    WakeAllConditionVariable(&bucket.condition);
    ReleaseSRWLockExclusive(&bucket.lock);
  }
};

}  // namespace mozilla::detail

#endif
