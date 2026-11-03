#requires -version 3.0
param([string]$OutputPath, [switch]$FunctionsOnly)

$ErrorActionPreference = 'Stop'

function Convert-RvaToOffset([uint32]$Rva, $Sections, [uint32]$HeaderSize) {
    if ($Rva -lt $HeaderSize) { return [int64]$Rva }
    foreach ($section in $Sections) {
        if ($Rva -ge $section.Address -and $Rva -lt ($section.Address + $section.Size)) {
            return [int64]($section.Offset + $Rva - $section.Address)
        }
    }
    throw ('Unmapped PE RVA: ' + $Rva)
}

function Read-AsciiString([byte[]]$Bytes, [int64]$Offset) {
    $end = $Offset
    while ($end -lt $Bytes.Length -and $Bytes[$end] -ne 0) { $end++ }
    if ($end -eq $Bytes.Length) { throw 'Unterminated PE export string' }
    return [Text.Encoding]::ASCII.GetString($Bytes, [int]$Offset, [int]($end - $Offset))
}

function Read-PeExportMap([string]$Path) {
    $bytes = [IO.File]::ReadAllBytes($Path)
    if ([BitConverter]::ToUInt16($bytes, 0) -ne 0x5a4d) { throw 'Invalid MZ header' }
    $pe = [BitConverter]::ToInt32($bytes, 0x3c)
    if ([BitConverter]::ToUInt32($bytes, $pe) -ne 0x4550) { throw 'Invalid PE signature' }
    $sectionCount = [BitConverter]::ToUInt16($bytes, $pe + 6)
    $optionalSize = [BitConverter]::ToUInt16($bytes, $pe + 20)
    $optional = $pe + 24
    $magic = [BitConverter]::ToUInt16($bytes, $optional)
    if ($magic -eq 0x20b) { $directory = $optional + 112 }
    elseif ($magic -eq 0x10b) { $directory = $optional + 96 }
    else { throw 'Unsupported PE optional header' }
    $headerSize = [BitConverter]::ToUInt32($bytes, $optional + 60)
    $sections = @()
    for ($i = 0; $i -lt $sectionCount; $i++) {
        $p = $optional + $optionalSize + $i * 40
        $sections += [pscustomobject]@{
            Address = [BitConverter]::ToUInt32($bytes, $p + 12)
            Size = [Math]::Max([BitConverter]::ToUInt32($bytes, $p + 8), [BitConverter]::ToUInt32($bytes, $p + 16))
            Offset = [BitConverter]::ToUInt32($bytes, $p + 20)
        }
    }
    $exports = @{}
    $exportRva = [BitConverter]::ToUInt32($bytes, $directory)
    $exportSize = [BitConverter]::ToUInt32($bytes, $directory + 4)
    if ($exportRva) {
        $exp = Convert-RvaToOffset $exportRva $sections $headerSize
        $base = [BitConverter]::ToUInt32($bytes, $exp + 16)
        $count = [BitConverter]::ToUInt32($bytes, $exp + 24)
        $functions = Convert-RvaToOffset ([BitConverter]::ToUInt32($bytes, $exp + 28)) $sections $headerSize
        $names = Convert-RvaToOffset ([BitConverter]::ToUInt32($bytes, $exp + 32)) $sections $headerSize
        $ordinals = Convert-RvaToOffset ([BitConverter]::ToUInt32($bytes, $exp + 36)) $sections $headerSize
        for ($i = 0; $i -lt $count; $i++) {
            $nameOffset = Convert-RvaToOffset ([BitConverter]::ToUInt32($bytes, $names + $i * 4)) $sections $headerSize
            $name = Read-AsciiString $bytes $nameOffset
            $ordinalIndex = [BitConverter]::ToUInt16($bytes, $ordinals + $i * 2)
            $functionRva = [BitConverter]::ToUInt32($bytes, $functions + $ordinalIndex * 4)
            $forwarder = $null
            if ($functionRva -ge $exportRva -and $functionRva -lt ($exportRva + $exportSize)) {
                $forwarder = Read-AsciiString $bytes (Convert-RvaToOffset $functionRva $sections $headerSize)
            }
            $exports[$name] = [pscustomobject]@{ Ordinal = $base + $ordinalIndex; Forwarder = $forwarder }
        }
    }
    return [pscustomobject]@{
        Machine = ('0x{0:x4}' -f [BitConverter]::ToUInt16($bytes, $pe + 4))
        OsVersion = ('{0}.{1}' -f [BitConverter]::ToUInt16($bytes, $optional + 40), [BitConverter]::ToUInt16($bytes, $optional + 42))
        SubsystemVersion = ('{0}.{1}' -f [BitConverter]::ToUInt16($bytes, $optional + 48), [BitConverter]::ToUInt16($bytes, $optional + 50))
        Exports = $exports
    }
}

if ($FunctionsOnly) { return }

$systemDirectory = [Environment]::GetFolderPath('System')
if ([IntPtr]::Size -eq 4 -and (Test-Path -LiteralPath (Join-Path $env:WINDIR 'Sysnative'))) {
    $systemDirectory = Join-Path $env:WINDIR 'Sysnative'
}
$checks = [ordered]@{
    'kernel32.dll' = @('DiscardVirtualMemory', 'OfferVirtualMemory', 'ReclaimVirtualMemory', 'WaitOnAddress', 'GetSystemTimePreciseAsFileTime', 'SetThreadDescription', 'VirtualAlloc2', 'GetSystemCpuSetInformation', 'QueryUnbiasedInterruptTime', 'QueryUnbiasedInterruptTimePrecise')
    'kernelbase.dll' = @('DiscardVirtualMemory', 'OfferVirtualMemory', 'ReclaimVirtualMemory', 'WaitOnAddress', 'VirtualAlloc2', 'MapViewOfFile3', 'QueryUnbiasedInterruptTime', 'QueryUnbiasedInterruptTimePrecise')
    'bcryptprimitives.dll' = @('ProcessPrng')
    'user32.dll' = @('GetDpiForWindow', 'GetSystemMetricsForDpi', 'SetProcessDpiAwarenessContext', 'SetProcessDPIAware', 'GetPointerType')
    'shcore.dll' = @('SetProcessDpiAwareness', 'GetDpiForMonitor')
    'dcomp.dll' = @('DCompositionCreateDevice', 'DCompositionCreateDevice2', 'DCompositionCreateDevice3', 'DCompositionCreateSurfaceHandle')
    'dxgi.dll' = @('CreateDXGIFactory1', 'CreateDXGIFactory2')
}
$modules = @()
foreach ($name in $checks.Keys) {
    $file = Join-Path $systemDirectory $name
    if (-not (Test-Path -LiteralPath $file)) {
        $modules += [pscustomobject]@{ Module = $name; Exists = $false }
        continue
    }
    $info = Read-PeExportMap $file
    $symbols = @()
    foreach ($symbol in $checks[$name]) {
        $entry = $info.Exports[$symbol]
        $symbols += [pscustomobject]@{
            Name = $symbol
            Exported = $info.Exports.ContainsKey($symbol)
            Forwarder = $(if ($null -ne $entry) { $entry.Forwarder } else { $null })
        }
    }
    $modules += [pscustomobject]@{
        Module = $name; Exists = $true; Path = $file
        Version = (Get-Item -LiteralPath $file).VersionInfo.FileVersion
        Machine = $info.Machine; OsVersion = $info.OsVersion
        SubsystemVersion = $info.SubsystemVersion; Symbols = $symbols
    }
}
$os = Get-CimInstance Win32_OperatingSystem
$result = [pscustomobject]@{
    Os = [pscustomobject]@{ Caption = $os.Caption; Version = $os.Version; Build = $os.BuildNumber; Architecture = $os.OSArchitecture }
    RamBytes = (Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory
    Cpu = @(Get-CimInstance Win32_Processor | Select-Object Name, NumberOfCores, NumberOfLogicalProcessors)
    Gpu = @(Get-CimInstance Win32_VideoController | Select-Object Name, DriverVersion, PNPDeviceID)
    SystemDirectory = $systemDirectory
    Modules = $modules
    Scope = 'Reads PE exports from disk. Does not load optional DLLs, compile code, call the probed APIs, or verify API behavior/GPU acceleration.'
}
$json = $result | ConvertTo-Json -Depth 8
if ($OutputPath) {
    $absoluteOutput = [IO.Path]::GetFullPath($OutputPath)
    [IO.File]::WriteAllText($absoluteOutput, $json + [Environment]::NewLine, (New-Object Text.UTF8Encoding $false))
    Write-Output ('Saved export inventory: ' + $absoluteOutput)
} else {
    Write-Output $json
}
