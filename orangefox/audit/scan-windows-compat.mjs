import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const supplemental = process.argv.includes("--supplement");
const out = path.join(root, "orangefox", "audit", supplemental ? "static-supplement" : "static");
await fs.mkdir(out, { recursive: true });
const tracked = execFileSync("git", ["ls-files", "-z"], { maxBuffer: 128 * 1024 * 1024 })
  .toString("utf8").split("\0").filter(Boolean);
const sourceExtensions = new Set([
  ".c", ".cc", ".cpp", ".cxx", ".h", ".hh", ".hpp", ".hxx", ".rs", ".asm", ".s",
  ".py", ".configure", ".build", ".mozbuild", ".gn", ".gni", ".gyp", ".gypi", ".cmake",
  ".in", ".nsi", ".nsh", ".def", ".rc", ".manifest", ".xml", ".ver", ".js", ".mjs",
  ".toml", ".yaml", ".yml", ".json", ".txt", ".md", ".mk", ".sh", ".ps1", ".bat",
]);
const supplementalExtensions = new Set([
  ".inc", ".ini", ".conf", ".cfg", ".wxs", ".props", ".targets", ".vcxproj", ".vcproj",
  ".cppm", ".inl", ".common", ".idl", ".webidl", ".ipdl", ".ipdlh", ".cjs", ".ts",
  ".tsx", ".jsx", ".ftl", ".properties", ".mn", ".rst", ".make", ".mak", ".nmake",
  ".ac", ".m4", ".cmd", ".patch",
]);
const rules = [
  ["baseline", /\b(?:WINVER|_WIN32_WINNT|NTDDI_VERSION|WIN32_SUBSYSTEM_VERSION|MIN_WINDOWS_VERSION|WINNT_VERSION)\b|[/-]SUBSYSTEM:|[/-]subsystem:|(?:MinVersion|TargetPlatformMinVersion)\s*=/g],
  ["os_gate", /\b(?:IsWin(?:7|8|10|11)\w*|IsWindows(?:7|8|10|11)\w*|AtLeastWin(?:7|8|10|11)|AtMostWin(?:7|8|10|11)|WindowsVersion::\w+|Version::WIN(?:7|8|10|11)\w*)\b|Windows 10 (?:or|and) (?:later|above)|Windows 10 (?:is )?required/g],
  ["new_api", /\b(?:DiscardVirtualMemory|OfferVirtualMemory|ReclaimVirtualMemory|VirtualAlloc2(?:FromApp)?|MapViewOfFile3(?:FromApp)?|UnmapViewOfFile2|ProcessPrng|SetThreadDescription|GetThreadDescription|GetTempPath2[AW]?|IsWow64Process2|GetSystemCpuSetInformation|SetThreadSelectedCpuSets|SetProcessDefaultCpuSets|GetProcessDefaultCpuSetMasks|GetDpiForWindow|GetDpiForSystem|GetSystemMetricsForDpi|AdjustWindowRectExForDpi|EnableNonClientDpiScaling|SetThreadDpiAwarenessContext|GetThreadDpiAwarenessContext|GetAwarenessFromDpiAwarenessContext|AreDpiAwarenessContextsEqual|SetProcessDpiAwarenessContext|GetDpiForMonitor|SetProcessDpiAwareness|GetProcessDpiAwareness|GetUserDefaultGeoName|GetSystemDefaultGeoName|GetAutoRotationState|GetPointerDevices|GetPointerDeviceRects|GetCurrentInputMessageSource|GetWindowDpiAwarenessContext|IsValidDpiAwarenessContext|GetWindowBand|SetProcessValidCallTargets|GetMemoryErrorHandlingCapabilities|SetThreadSelectedCpuSetMasks|GetMachineTypeAttributes|GetProcessInformation|SetProcessInformation|GetThreadInformation|SetThreadInformation|CreateFile2FromAppW|BCryptHash|GetPackageFullName|GetPackageFamilyName|GetApplicationUserModelId|RoGetActivationFactory|RoInitialize|WindowsCreateString|GetOverlappedResultEx|WaitOnAddress|WakeByAddressAll|WakeByAddressSingle)\b/g],
  ["memory", /\b(?:DiscardVirtualMemory|OfferVirtualMemory|ReclaimVirtualMemory|MEM_RESET(?:_UNDO)?|MEM_DECOMMIT|MEM_COMMIT)\b/g],
  ["gpu", /\b(?:ID3D11Device[2345]|ID3D11DeviceContext[234]|IDComposition(?:Device[234]|DesktopDevice|Visual[234])|DXGI_SWAP_EFFECT_FLIP_DISCARD|DCompositionCreateDevice[23]|DCompositionCreateSurfaceHandle|CreateDXGIFactory[12]|IDXGIFactory[4567]|IDXGISwapChain[234]|D3D_FEATURE_LEVEL_1[12]_[012])\b/g],
  ["font", /\b(?:IDWriteFactory[2345678]|IDWriteFontFace[34567]|DWriteCreateFactory|ID2D1Factory[2345678])\b/g],
  ["sandbox", /\b(?:PROC_THREAD_ATTRIBUTE_(?:CHILD_PROCESS_POLICY|DESKTOP_APP_POLICY|ALL_APPLICATION_PACKAGES_POLICY|COMPONENT_FILTER|MITIGATION_POLICY)|SetProcessMitigationPolicy|GetProcessMitigationPolicy|WIN32K_SYSCALL_DISABLE|MITIGATION_(?:DYNAMIC_CODE|EXTENSION_POINT))\b/g],
  ["modern_dll", /api-ms-win-[\w-]+\.dll|ext-ms-win-[\w-]+\.dll|\b(?:d3d12|dcomp|twinapi(?:\.appcore)?|bcryptprimitives|CoreMessaging|WinAppRuntime)\.dll|WindowsAppSDK|windowsappsdk|Microsoft\.UI\./g],
  ["cpu_build", /target-cpu|target-feature|[-/]march[=:]|-mavx2?\b|[-/]arch:AVX2?\b|RUSTFLAGS.*(?:avx|sse)/g],
  ["rust_baseline", /win7-windows|rustc_min_version|MINIMUM_RUST_VERSION|getrandom_backend|windows_legacy|windows-targets/g],
];
const groups = Object.fromEntries(rules.map(([name]) => [name, []]));
const summary = {
  pass: supplemental ? "supplemental" : "main",
  commit: execFileSync("git", ["rev-parse", "HEAD"]).toString().trim(),
  trackedFiles: tracked.length, textFilesRead: 0, bytesRead: 0, nonTextSkipped: 0,
  extensionsSkipped: {}, oversizedSkipped: [], readErrors: [], perTopLevel: {},
  testsIncluded: 0, generatedBindingsIncluded: 0,
};
const candidates = tracked.filter(file => {
  const ext = path.extname(file).toLowerCase();
  const base = path.posix.basename(file);
  if (supplemental && supplementalExtensions.has(ext)) return true;
  if (!supplemental && (sourceExtensions.has(ext) || /^(?:moz\.build|moz\.configure|CMakeLists\.txt|Makefile(?:\.in)?|Cargo\.lock|mozconfig.*)$/.test(base))) return true;
  summary.extensionsSkipped[ext || "(none)"] = (summary.extensionsSkipped[ext || "(none)"] || 0) + 1;
  return false;
});
summary.candidateTextFiles = candidates.length;
let cursor = 0;
async function worker() {
  for (;;) {
    const index = cursor++;
    if (index >= candidates.length) return;
    const file = candidates[index];
    let data;
    try {
      data = await fs.readFile(path.join(root, file));
      if (data.length > 64 * 1024 * 1024) {
        summary.oversizedSkipped.push({ file, bytes: data.length });
        continue;
      }
      if (data.subarray(0, 8192).includes(0)) {
        summary.nonTextSkipped++;
        continue;
      }
    } catch (error) {
      summary.readErrors.push({ file, message: error.message });
      continue;
    }
    summary.textFilesRead++;
    summary.bytesRead += data.length;
    const top = file.split("/")[0];
    summary.perTopLevel[top] = (summary.perTopLevel[top] || 0) + 1;
    const test = /(?:^|\/)(?:test(?:s|ing)?|gtest|mochitest|reftests|crashtests|jit-test|jstests|unittests|wrench|examples)(?:\/|\.)/.test(file);
    const bindings = /^third_party\/rust\/(?:windows(?:-sys|-targets|-link)?|winapi)\//.test(file);
    if (test) summary.testsIncluded++;
    if (bindings) summary.generatedBindingsIncluded++;
    const text = data.toString("utf8");
    const relevant = rules.some(([, regex]) => { regex.lastIndex = 0; return regex.test(text); });
    if (!relevant) continue;
    const lines = text.split(/\r?\n/);
    for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
      const line = lines[lineIndex];
      for (const [name, regex] of rules) {
        if (name === "cpu_build" && !/\.(?:py|configure|build|mozbuild|gn|gni|gyp|gypi|cmake|toml|in|mk|sh|ps1|bat|yml|yaml)$/.test(file)) continue;
        regex.lastIndex = 0;
        const symbols = [...line.matchAll(regex)].map(match => match[0]);
        if (!symbols.length) continue;
        const trimmed = line.trim();
        const kind = bindings || /(?:pub\s+(?:unsafe\s+)?fn|windows_link::link!|windows_targets::link!)/.test(line)
          ? "binding_or_declaration"
          : /^(?:\/\/|\/\*|\*|#\s|<!--)/.test(trimmed) ? "comment"
          : /GetProcAddress|GetProcAddressDynamic|GetFunction|LoadFunction|GetSymbol/.test(lines.slice(Math.max(0, lineIndex - 3), lineIndex + 4).join("\n")) ? "near_dynamic_lookup"
          : "needs_manual_review";
        groups[name].push({ file, line: lineIndex + 1, symbols: [...new Set(symbols)], kind, test, text: line.slice(0, 1200) });
      }
    }
  }
}
await Promise.all(Array.from({ length: 8 }, worker));
summary.counts = {};
for (const [name, hits] of Object.entries(groups)) {
  hits.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  summary.counts[name] = { lines: hits.length, files: new Set(hits.map(hit => hit.file)).size, nonTestNonBindingLines: hits.filter(hit => !hit.test && hit.kind !== "binding_or_declaration").length };
  await fs.writeFile(path.join(out, `${name}.json`), JSON.stringify(hits, null, 2) + "\n");
}
await fs.writeFile(path.join(out, "coverage.json"), JSON.stringify(summary, null, 2) + "\n");
console.log(JSON.stringify({ ...summary, extensionsSkipped: Object.keys(summary.extensionsSkipped).length }, null, 2));
