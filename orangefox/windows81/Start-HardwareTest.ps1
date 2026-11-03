#requires -version 3.0
[CmdletBinding()]
param(
    [string]$ApplicationDirectory,
    [string]$OutputDirectory = (Join-Path $PSScriptRoot 'results'),
    [ValidateRange(0, 3600)][int]$MonitorSeconds = 120
)

$ErrorActionPreference = 'Stop'
$probe = Join-Path $PSScriptRoot 'probe-windows-exports.ps1'
if (-not (Test-Path -LiteralPath $probe)) {
    $probe = Join-Path $PSScriptRoot '..\audit\probe-windows-exports.ps1'
}
if (-not (Test-Path -LiteralPath $probe)) { throw 'Missing probe-windows-exports.ps1' }

function Get-PackageProcesses([string]$Directory) {
    Get-Process -ErrorAction SilentlyContinue | Where-Object {
        try { $_.Path -and [IO.Path]::GetDirectoryName($_.Path) -eq $Directory }
        catch { $false }
    }
}

function Write-JsonFile($Value, [string]$Path) {
    [IO.File]::WriteAllText($Path, ($Value | ConvertTo-Json -Depth 8), (New-Object Text.UTF8Encoding $false))
}

$appDirectory = $null
if ($ApplicationDirectory) {
    $appDirectory = (Resolve-Path -LiteralPath $ApplicationDirectory).ProviderPath.TrimEnd('\')
    $executable = Join-Path $appDirectory 'orangefox.exe'
    if (-not (Test-Path -LiteralPath $executable -PathType Leaf)) {
        throw 'ApplicationDirectory must contain orangefox.exe from the OrangeFox build.'
    }
    if ([Environment]::Is64BitOperatingSystem -and [IntPtr]::Size -eq 4) {
        throw 'Run this test in 64-bit Windows PowerShell.'
    }
    if (@(Get-PackageProcesses $appDirectory).Count) {
        throw 'Close the processes from this OrangeFox directory before testing.'
    }
}

$runName = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [Guid]::NewGuid().ToString('N').Substring(0, 8)
$runDirectory = [IO.Path]::GetFullPath((Join-Path $OutputDirectory $runName))
New-Item -ItemType Directory -Path $runDirectory -Force | Out-Null
& $probe -OutputPath (Join-Path $runDirectory 'hardware-exports.json')

$os = Get-CimInstance Win32_OperatingSystem
Write-JsonFile ([ordered]@{
    Started = (Get-Date).ToString('o')
    IsWindows81 = ([version]$os.Version).Major -eq 6 -and ([version]$os.Version).Minor -eq 3
    OsVersion = $os.Version
    PowerShellVersion = $PSVersionTable.PSVersion.ToString()
    ApplicationDirectory = $appDirectory
    MonitorSeconds = $MonitorSeconds
    Scope = 'Hardware inventory and process memory; acceleration must be checked in about:support.'
}) (Join-Path $runDirectory 'session.json')

if (-not $appDirectory) {
    Write-Output ('Inventory only; no application started. Results: ' + $runDirectory)
    return
}

. $probe -FunctionsOnly
$binaries = @()
foreach ($name in @('orangefox.exe', 'mozglue.dll', 'xul.dll', 'crashreporter.exe')) {
    $file = Join-Path $appDirectory $name
    if (-not (Test-Path -LiteralPath $file)) { continue }
    $info = Read-PeExportMap $file
    $stream = [IO.File]::OpenRead($file)
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $hash = [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '').ToLowerInvariant() }
    finally { $stream.Dispose(); $sha.Dispose() }
    $binaries += [pscustomobject]@{
        File = $name; Sha256 = $hash; Machine = $info.Machine
        OsVersion = $info.OsVersion; SubsystemVersion = $info.SubsystemVersion
    }
}
Write-JsonFile $binaries (Join-Path $runDirectory 'binaries.json')
if (@($binaries | Where-Object { [version]$_.OsVersion -gt [version]'6.2' -or [version]$_.SubsystemVersion -gt [version]'6.2' }).Count) {
    throw ('PE minimum exceeds 6.2; see ' + (Join-Path $runDirectory 'binaries.json'))
}

$profile = Join-Path $runDirectory 'profile'
New-Item -ItemType Directory -Path $profile | Out-Null
Start-Process -FilePath $executable -WorkingDirectory $appDirectory -ArgumentList @(
    '-no-remote', '-profile', ('"{0}"' -f $profile), 'about:support'
) | Out-Null
Write-Output ('New test profile: ' + $profile)
Write-Output 'Check hardware WebRender, active adapter and decision log in about:support. Save its text in the result directory.'

$deadline = (Get-Date).AddSeconds($MonitorSeconds)
$gracePeriod = (Get-Date).AddSeconds(10)
$seenProcess = $false
$samples = New-Object 'System.Collections.Generic.List[object]'
while ((Get-Date) -lt $deadline) {
    $processes = @(Get-PackageProcesses $appDirectory)
    if ($processes.Count) { $seenProcess = $true }
    if (-not $processes.Count -and ($seenProcess -or (Get-Date) -ge $gracePeriod)) { break }
    foreach ($process in $processes) {
        try {
            $samples.Add([pscustomobject]@{
                Time = (Get-Date).ToString('o'); Pid = $process.Id; Name = $process.ProcessName
                PrivateBytes = $process.PrivateMemorySize64; WorkingSetBytes = $process.WorkingSet64
                CpuSeconds = $process.TotalProcessorTime.TotalSeconds; Handles = $process.HandleCount
            })
        } catch { Write-Verbose ('Process exited during sampling: ' + $process.Id) }
    }
    Start-Sleep -Seconds 5
}
if ($samples.Count) {
    $samples | Export-Csv -LiteralPath (Join-Path $runDirectory 'process-memory.csv') -NoTypeInformation -Encoding UTF8
} elseif ($MonitorSeconds) {
    Write-Warning 'No OrangeFox process was observed. Record any loader error; this is not a passed startup test.'
}
Write-Output ('Results: ' + $runDirectory)
Write-Output 'Sampling finished. The browser remains under your control; close it normally after testing.'
