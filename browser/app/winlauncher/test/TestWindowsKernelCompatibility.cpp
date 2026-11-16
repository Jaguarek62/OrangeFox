/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "WindowsKernelCompatibility.h"

#include <stdio.h>
#include <string>

#include "mozilla/Assertions.h"

using mozilla::windowscompat::IsConfiguredSecondSystemRuntimeLoaded;

static void SetRuntime(HKEY aKey, const std::wstring& aPath,
                       DWORD aType = REG_SZ) {
#ifdef _WIN64
  const auto* valueName = L"Ntdll64Path";
#else
  const auto* valueName = L"Ntdll32Path";
#endif
  MOZ_RELEASE_ASSERT(
      ::RegSetValueExW(aKey, valueName, 0, aType,
                       reinterpret_cast<const BYTE*>(aPath.c_str()),
                       (aPath.size() + 1) * sizeof(wchar_t)) == ERROR_SUCCESS);
}

int main() {
  MOZ_RELEASE_ASSERT(!mozilla::windowscompat::FindActiveExtendedKernel());

  std::wstring keyName = L"Software\\OrangeFox\\Tests\\KernelCompatibility-" +
                         std::to_wstring(::GetCurrentProcessId());
  HKEY key;
  MOZ_RELEASE_ASSERT(::RegCreateKeyExW(HKEY_CURRENT_USER, keyName.c_str(), 0,
                                       nullptr, REG_OPTION_VOLATILE,
                                       KEY_ALL_ACCESS, nullptr, &key,
                                       nullptr) == ERROR_SUCCESS);
  MOZ_RELEASE_ASSERT(!IsConfiguredSecondSystemRuntimeLoaded(key));

  wchar_t loadedPath[32768];
  MOZ_RELEASE_ASSERT(::GetModuleFileNameW(::GetModuleHandleW(L"kernel32.dll"),
                                          loadedPath, std::size(loadedPath)));
  SetRuntime(key, loadedPath);
  MOZ_RELEASE_ASSERT(IsConfiguredSecondSystemRuntimeLoaded(key));
  SetRuntime(key, std::wstring(L"\\??\\") + loadedPath);
  MOZ_RELEASE_ASSERT(IsConfiguredSecondSystemRuntimeLoaded(key));
  SetRuntime(key, std::wstring(L"\\\\?\\") + loadedPath);
  MOZ_RELEASE_ASSERT(IsConfiguredSecondSystemRuntimeLoaded(key));
  SetRuntime(key, L"%SystemRoot%\\System32\\kernel32.dll", REG_EXPAND_SZ);
  MOZ_RELEASE_ASSERT(IsConfiguredSecondSystemRuntimeLoaded(key));

  SetRuntime(key, L"C:\\OrangeFox-unused-runtime\\kernel32.dll");
  MOZ_RELEASE_ASSERT(!IsConfiguredSecondSystemRuntimeLoaded(key));
  SetRuntime(key, L"kernel32.dll");
  MOZ_RELEASE_ASSERT(!IsConfiguredSecondSystemRuntimeLoaded(key));
  SetRuntime(key, L"");
  MOZ_RELEASE_ASSERT(!IsConfiguredSecondSystemRuntimeLoaded(key));
  SetRuntime(key, std::wstring(32769, L'x'));
  MOZ_RELEASE_ASSERT(!IsConfiguredSecondSystemRuntimeLoaded(key));

  ::RegCloseKey(key);
  MOZ_RELEASE_ASSERT(::RegDeleteKeyW(HKEY_CURRENT_USER, keyName.c_str()) ==
                     ERROR_SUCCESS);
  puts("TEST-PASS | WindowsKernelCompatibility | native and configured paths");
  return 0;
}
