/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <d3dcompiler.h>
#include <fstream>
#include <string>

int WINAPI WinMain(HINSTANCE, HINSTANCE, LPSTR, int) {
  wchar_t executable[MAX_PATH];
  DWORD length = GetModuleFileNameW(nullptr, executable, MAX_PATH);
  if (!length || length >= MAX_PATH) {
    return 2;
  }
  std::wstring directory(executable);
  directory.resize(directory.find_last_of(L'\\') + 1);
  HMODULE module = LoadLibraryW((directory + L"d3dcompiler_47.dll").c_str());
  DWORD loadError = module ? ERROR_SUCCESS : GetLastError();
  bool compiled = false;
  HRESULT result = E_FAIL;
  if (module) {
    auto compile = reinterpret_cast<decltype(&D3DCompile)>(
        GetProcAddress(module, "D3DCompile"));
    if (compile) {
      const char shader[] =
          "float4 main() : SV_TARGET { return float4(0.15, 0.6, 0.3, 1.0); }";
      ID3DBlob* code = nullptr;
      ID3DBlob* errors = nullptr;
      result = compile(shader, sizeof(shader) - 1, nullptr, nullptr, nullptr,
                       "main", "ps_4_0", 0, 0, &code, &errors);
      compiled = SUCCEEDED(result) && code && code->GetBufferSize() > 0;
      if (code) {
        code->Release();
      }
      if (errors) {
        errors->Release();
      }
    }
    FreeLibrary(module);
  }
  std::ofstream report(directory + L"win7-d3dcompiler.json");
  report << std::boolalpha << "{\"passed\":" << compiled
         << ",\"loaded\":" << (module != nullptr)
         << ",\"loadError\":" << loadError << ",\"hresult\":" << result
         << "}\n";
  return compiled && report.good() ? 0 : 1;
}
