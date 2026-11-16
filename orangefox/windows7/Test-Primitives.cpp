/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdio.h>
#include <string.h>

#include "WindowsAddressWait.h"
#include "Win7AgileReference.h"

using mozilla::detail::WindowsAddressWait;

struct Shared {
  volatile LONG lock = 0;
  volatile LONG failed = 0;
  LONG counter = 0;
};

static DWORD WINAPI Worker(void* aContext) {
  auto* shared = static_cast<Shared*>(aContext);
  ULONGLONG deadline = GetTickCount64() + 25000;
  for (unsigned i = 0; i < 2500; ++i) {
    while (InterlockedCompareExchange(&shared->lock, 1, 0)) {
      LONG expected = 1;
      WindowsAddressWait::Wait(&shared->lock, &expected, sizeof(expected), 100);
      if (GetTickCount64() >= deadline) {
        InterlockedExchange(&shared->failed, 1);
        return 1;
      }
    }
    ++shared->counter;
    InterlockedExchange(&shared->lock, 0);
    WindowsAddressWait::Wake(const_cast<LONG*>(&shared->lock));
  }
  return 0;
}

static bool TestContention() {
  Shared shared;
  HANDLE threads[8]{};
  DWORD count = 0;
  for (; count < 8; ++count) {
    threads[count] = CreateThread(nullptr, 0, Worker, &shared, 0, nullptr);
    if (!threads[count]) {
      break;
    }
  }
  if (count) {
    WaitForMultipleObjects(count, threads, TRUE, INFINITE);
  }
  for (DWORD i = 0; i < count; ++i) {
    CloseHandle(threads[i]);
  }
  return count == 8 && !shared.failed && shared.counter == 20000;
}

static bool TestUnwindTable() {
#ifdef _WIN64
  BYTE* memory = static_cast<BYTE*>(
      VirtualAlloc(nullptr, 4096, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE));
  if (!memory) {
    return false;
  }
  auto* table = reinterpret_cast<RUNTIME_FUNCTION*>(memory);
  table->BeginAddress = 64;
  table->EndAddress = 128;
  table->UnwindData = 256;
  memory[256] = 1;
  bool result = false;
  if (RtlAddFunctionTable(table, 1, reinterpret_cast<DWORD64>(memory))) {
    DWORD64 base = 0;
    result = RtlLookupFunctionEntry(reinterpret_cast<DWORD64>(memory + 80),
                                    &base, nullptr) == table &&
             base == reinterpret_cast<DWORD64>(memory);
    result = RtlDeleteFunctionTable(table) && result;
  }
  VirtualFree(memory, 0, MEM_RELEASE);
  return result;
#else
  return false;
#endif
}

struct AgileContext {
  IAgileReference* reference;
  bool resolved = false;
};

static DWORD WINAPI ResolveAgileReference(void* aContext) {
  auto* context = static_cast<AgileContext*>(aContext);
  if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED))) {
    return 1;
  }
  IStream* stream = nullptr;
  IUnknown* unknown = nullptr;
  context->resolved =
      SUCCEEDED(context->reference->Resolve(IID_PPV_ARGS(&stream))) &&
      SUCCEEDED(context->reference->Resolve(IID_PPV_ARGS(&unknown)));
  if (stream) {
    STATSTG stat{};
    context->resolved =
        context->resolved && SUCCEEDED(stream->Stat(&stat, STATFLAG_NONAME));
    stream->Release();
  }
  if (unknown) {
    unknown->Release();
  }
  CoUninitialize();
  return context->resolved ? 0 : 1;
}

static bool TestAgileReference() {
  using mozilla::mscom::detail::Win7AgileReference;
  if (FAILED(CoInitializeEx(nullptr, COINIT_MULTITHREADED))) {
    return false;
  }
  IStream* stream = nullptr;
  IAgileReference* reference = nullptr;
  bool result = SUCCEEDED(CreateStreamOnHGlobal(nullptr, TRUE, &stream));
  if (result) {
    result = SUCCEEDED(
        Win7AgileReference::Create(__uuidof(IStream), stream, &reference));
    stream->Release();
  }
  if (result) {
    AgileContext context{reference};
    HANDLE thread =
        CreateThread(nullptr, 0, ResolveAgileReference, &context, 0, nullptr);
    result = thread && WaitForSingleObject(thread, 10000) == WAIT_OBJECT_0;
    if (thread) {
      if (!result) {
        WaitForSingleObject(thread, INFINITE);
      }
      CloseHandle(thread);
    }
    result = result && context.resolved;
    reference->Release();
  }
  CoUninitialize();
  return result;
}

int WINAPI WinMain(HINSTANCE, HINSTANCE, LPSTR, int) {
  volatile LONG value = 1;
  LONG expected = 0;
  bool mismatch =
      WindowsAddressWait::Wait(&value, &expected, sizeof(expected), 0);
  expected = 1;
  bool timeout =
      !WindowsAddressWait::Wait(&value, &expected, sizeof(expected), 20) &&
      GetLastError() == ERROR_TIMEOUT;
  bool invalid = !WindowsAddressWait::Wait(&value, &expected, 3, 0) &&
                 GetLastError() == ERROR_INVALID_PARAMETER;
  bool contention = TestContention();
  bool unwind = TestUnwindTable();
  bool agile = TestAgileReference();
  HMODULE kernel = GetModuleHandleW(L"kernelbase.dll");
  bool nativeWait = GetProcAddress(kernel, "WaitOnAddress") != nullptr;
  OSVERSIONINFOW version{};
  version.dwOSVersionInfoSize = sizeof(version);
  auto getVersion = reinterpret_cast<LONG(WINAPI*)(OSVERSIONINFOW*)>(
      GetProcAddress(GetModuleHandleW(L"ntdll.dll"), "RtlGetVersion"));
  if (getVersion) {
    getVersion(&version);
  }

  char path[MAX_PATH];
  DWORD length = GetModuleFileNameA(nullptr, path, sizeof(path));
  if (!length || length >= sizeof(path)) {
    return 2;
  }
  char* separator = strrchr(path, '\\');
  DWORD rustResult = 2;
  if (separator &&
      !strcpy_s(separator + 1, sizeof(path) - (separator + 1 - path),
                "RustStdTest.exe")) {
    STARTUPINFOA startup{};
    startup.cb = sizeof(startup);
    PROCESS_INFORMATION process{};
    if (CreateProcessA(path, nullptr, nullptr, nullptr, FALSE, 0, nullptr,
                       nullptr, &startup, &process)) {
      if (WaitForSingleObject(process.hProcess, 10000) == WAIT_OBJECT_0) {
        GetExitCodeProcess(process.hProcess, &rustResult);
      } else {
        TerminateProcess(process.hProcess, 2);
      }
      CloseHandle(process.hThread);
      CloseHandle(process.hProcess);
    }
  }
  if (!separator ||
      strcpy_s(separator + 1, sizeof(path) - (separator + 1 - path),
               "win7-primitives.json")) {
    return 2;
  }
  FILE* output = nullptr;
  if (fopen_s(&output, path, "wb") || !output) {
    return 2;
  }
  fprintf(
      output,
      "{\"mismatch\":%s,\"timeout\":%s,\"invalidSize\":%s,"
      "\"contention20000\":%s,\"unwindRegistration\":%s,\"agileReference\":%s,"
      "\"nativeWaitAvailable\":%s,\"osMajor\":%lu,\"osMinor\":%lu,"
      "\"osBuild\":%lu,\"rustExitCode\":%lu}\n",
      mismatch ? "true" : "false", timeout ? "true" : "false",
      invalid ? "true" : "false", contention ? "true" : "false",
      unwind ? "true" : "false", agile ? "true" : "false",
      nativeWait ? "true" : "false", version.dwMajorVersion,
      version.dwMinorVersion, version.dwBuildNumber, rustResult);
  fclose(output);
  return mismatch && timeout && invalid && contention && unwind && agile &&
                 !rustResult
             ? 0
             : 1;
}
