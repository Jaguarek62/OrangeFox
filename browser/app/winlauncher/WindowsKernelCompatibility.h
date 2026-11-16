/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef mozilla_WindowsKernelCompatibility_h
#define mozilla_WindowsKernelCompatibility_h

#include <windows.h>
#include <cwchar>
#include <memory>

namespace mozilla::windowscompat {

inline constexpr const wchar_t* kSecondSystemModules[] = {
    L"ntdlx.dll", L"p_ntb.dll", L"pwrs_k32.dll", L"pwrb_k32.dll"};

inline const wchar_t* FindSecondSystemModule() {
  for (const wchar_t* name : kSecondSystemModules) {
    if (::GetModuleHandleW(name)) {
      return name;
    }
  }
  return nullptr;
}

inline bool IsConfiguredSecondSystemRuntimeLoaded(HKEY aConfigKey) {
#ifdef _WIN64
  constexpr auto valueName = L"Ntdll64Path";
#else
  constexpr auto valueName = L"Ntdll32Path";
#endif
  constexpr DWORD flags = RRF_RT_REG_SZ | RRF_RT_REG_EXPAND_SZ;
  DWORD bytes = 0;
  if (::RegGetValueW(aConfigKey, nullptr, valueName, flags, nullptr, nullptr,
                     &bytes) != ERROR_SUCCESS ||
      bytes < sizeof(wchar_t) || bytes > 32768 * sizeof(wchar_t) ||
      bytes % sizeof(wchar_t)) {
    return false;
  }
  auto path = std::make_unique<wchar_t[]>(bytes / sizeof(wchar_t) + 1);
  if (::RegGetValueW(aConfigKey, nullptr, valueName, flags, nullptr, path.get(),
                     &bytes) != ERROR_SUCCESS) {
    return false;
  }
  path[bytes / sizeof(wchar_t)] = L'\0';
  const wchar_t* modulePath = path.get();
  if (!wcsncmp(modulePath, L"\\??\\", 4) ||
      !wcsncmp(modulePath, L"\\\\?\\", 4)) {
    modulePath += 4;
  }
  // A module name alone could match an unrelated DLL in another directory.
  if (wcslen(modulePath) < 3 || modulePath[1] != L':' ||
      modulePath[2] != L'\\') {
    return false;
  }
  return ::GetModuleHandleW(modulePath) != nullptr;
}

inline const wchar_t* FindActiveExtendedKernel() {
  // Do not gate this on the reported OS version: Second System can spoof it.
  if (const auto* module = FindSecondSystemModule()) {
    return module;
  }
  HKEY configKey;
  if (::RegOpenKeyExW(HKEY_CURRENT_USER, L"Software\\LSC\\SecondSystem", 0,
                      KEY_QUERY_VALUE, &configKey) != ERROR_SUCCESS) {
    return nullptr;
  }
  bool loaded = IsConfiguredSecondSystemRuntimeLoaded(configKey);
  ::RegCloseKey(configKey);
  return loaded ? L"Second System (configured NTDLL wrapper)" : nullptr;
}

}  // namespace mozilla::windowscompat

#endif
