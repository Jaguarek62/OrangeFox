#requires -version 3.0
param([string]$BaselineReport)
$ErrorActionPreference = 'Stop'

function Read-Registrations([string]$Path, [string]$Pattern) {
    foreach ($hive in @('CurrentUser', 'LocalMachine')) {
        foreach ($view in @('Registry64', 'Registry32')) {
            $root = [Microsoft.Win32.RegistryKey]::OpenBaseKey($hive, $view)
            try {
                $parent = $root.OpenSubKey($Path)
                if (-not $parent) { continue }
                try {
                    foreach ($name in $parent.GetSubKeyNames()) {
                        if ($name -notmatch $Pattern) { continue }
                        $key = $parent.OpenSubKey($name)
                        try {
                            $values = [ordered]@{}
                            foreach ($valueName in $key.GetValueNames()) {
                                $values[$valueName] = $key.GetValue($valueName)
                            }
                            $details = [ordered]@{}
                            foreach ($suffix in @('DefaultIcon', 'shell\open\command', 'Capabilities', 'Capabilities\FileAssociations', 'Capabilities\URLAssociations', 'TaskBarIDs')) {
                                $child = $key.OpenSubKey($suffix)
                                if (-not $child) { continue }
                                try {
                                    $childValues = [ordered]@{}
                                    foreach ($valueName in $child.GetValueNames()) {
                                        $childValues[$valueName] = $child.GetValue($valueName)
                                    }
                                    $details[$suffix] = $childValues
                                } finally { $child.Close() }
                            }
                            [pscustomobject]@{ Hive = $hive; View = $view; Path = "$Path\$name"; Values = $values; Details = $details }
                        } finally { $key.Close() }
                    }
                } finally { $parent.Close() }
            } finally { $root.Close() }
        }
    }
}

$families = @{
    Classes = @(Read-Registrations 'Software\Classes' '^(OrangeFox|Firefox)(HTML|URL|PDF|\.URL)')
    Browsers = @(Read-Registrations 'Software\Clients\StartMenuInternet' '^(OrangeFox|Firefox)')
    Uninstall = @(Read-Registrations 'Software\Microsoft\Windows\CurrentVersion\Uninstall' 'OrangeFox|Firefox')
    Installations = @(Read-Registrations 'Software\Mozilla' '^(OrangeFox|Firefox)$')
    AppPaths = @(Read-Registrations 'Software\Microsoft\Windows\CurrentVersion\App Paths' '^(orangefox|firefox)\.exe$')
    OrangeFoxNativeHosts = @(Read-Registrations 'Software\OrangeFox\NativeMessagingHosts' '.*')
    FirefoxNativeHosts = @(Read-Registrations 'Software\Mozilla\NativeMessagingHosts' '.*')
    BridgeHosts = @(Read-Registrations 'Software\Google\Chrome\NativeMessagingHosts' '^org\.(orangefox|mozilla\.firefox_bridge)')
}
$registeredApplications = @(
    foreach ($hive in @('CurrentUser', 'LocalMachine')) {
        foreach ($view in @('Registry64', 'Registry32')) {
            $root = [Microsoft.Win32.RegistryKey]::OpenBaseKey($hive, $view)
            try {
                $key = $root.OpenSubKey('Software\RegisteredApplications')
                if (-not $key) { continue }
                try {
                    foreach ($name in $key.GetValueNames()) {
                        if ($name -match '^(OrangeFox|Firefox)') {
                            [pscustomobject]@{ Hive = $hive; View = $view; Name = $name; Capabilities = $key.GetValue($name) }
                        }
                    }
                } finally { $key.Close() }
            } finally { $root.Close() }
        }
    }
)
$choices = [ordered]@{}
foreach ($extension in @('.htm', '.html', '.pdf')) {
    $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey("Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\$extension\UserChoice")
    if ($key) {
        try { $choices[$extension] = $key.GetValue('ProgId') } finally { $key.Close() }
    }
}
foreach ($protocol in @('http', 'https')) {
    $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey("Software\Microsoft\Windows\Shell\Associations\UrlAssociations\$protocol\UserChoice")
    if ($key) {
        try { $choices[$protocol] = $key.GetValue('ProgId') } finally { $key.Close() }
    }
}
$shell = New-Object -ComObject Shell.Application
$wscript = New-Object -ComObject WScript.Shell
$folders = @(
    [Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('CommonDesktopDirectory'),
    [Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('CommonPrograms'),
    (Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar')
)
$shortcuts = @(
    foreach ($folder in $folders) {
        if (-not (Test-Path -LiteralPath $folder)) { continue }
        foreach ($file in Get-ChildItem -LiteralPath $folder -Filter '*.lnk' -Recurse -ErrorAction SilentlyContinue) {
            $link = $wscript.CreateShortcut($file.FullName)
            if ($link.TargetPath -notmatch '(orangefox|firefox)\.exe$') { continue }
            $namespace = $shell.Namespace($file.DirectoryName)
            $item = $namespace.ParseName($file.Name)
            [pscustomobject]@{
                Path = $file.FullName; Target = $link.TargetPath; Arguments = $link.Arguments
                Icon = $link.IconLocation; AppUserModelID = $item.ExtendedProperty('System.AppUserModel.ID')
                TargetExists = (Test-Path -LiteralPath $link.TargetPath)
            }
        }
    }
)
$winrt = [ordered]@{}
try {
    $manager = [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
    $template = [Windows.UI.Notifications.ToastTemplateType, Windows.UI.Notifications, ContentType = WindowsRuntime]::ToastText03
    $xml = $manager::GetTemplateContent($template)
    $winrt.ToastText03 = $xml.GetXml()
} catch { $winrt.ToastError = $_.Exception.Message }
try {
    $settingsType = [Windows.UI.ViewManagement.UISettings, Windows.UI.ViewManagement, ContentType = WindowsRuntime]
    $settings = New-Object $settingsType.FullName
    $element = [Windows.UI.ViewManagement.UIElementType, Windows.UI.ViewManagement, ContentType = WindowsRuntime]::Window
    $color = $settings.UIElementColor($element)
    $winrt.UISettingsWindowColor = @($color.R, $color.G, $color.B, $color.A)
} catch { $winrt.UISettingsError = $_.Exception.Message }
$os = Get-WmiObject Win32_OperatingSystem
$report = [ordered]@{
    SchemaVersion = 1; RecordedAt = (Get-Date).ToString('o')
    OS = @{ Caption = $os.Caption; Version = $os.Version; Build = $os.BuildNumber }
    Registrations = $families; UserChoices = $choices; Shortcuts = $shortcuts; WinRT = $winrt
    RegisteredApplications = $registeredApplications
    Scope = 'Read-only registry/shortcut and original WinRT template/color probes. Does not pin, set defaults, display notifications or test actual toast delivery.'
}
if ($BaselineReport) {
    $baseline = Get-Content -LiteralPath $BaselineReport -Raw | ConvertFrom-Json
    $previous = @($baseline.Registrations.Classes + $baseline.Registrations.Browsers | Where-Object { $_.Path -match '\\Firefox' }) | ConvertTo-Json -Depth 12 -Compress
    $current = @($families.Classes + $families.Browsers | Where-Object { $_.Path -match '\\Firefox' }) | ConvertTo-Json -Depth 12 -Compress
    $report.FirefoxRegistrationsMatchBaseline = ($previous -eq $current)
}
$destination = Join-Path ([Environment]::GetFolderPath('Desktop')) ('OrangeFox-WindowsIntegration-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.json')
[IO.File]::WriteAllText($destination, ($report | ConvertTo-Json -Depth 12), (New-Object Text.UTF8Encoding $false))
Write-Output $destination
