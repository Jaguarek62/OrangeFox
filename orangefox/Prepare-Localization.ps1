param(
    [string]$LocalizationRoot = (Join-Path $env:USERPROFILE '.mozbuild\l10n-central')
)

$ErrorActionPreference = 'Stop'
$localizationSource = 'https://github.com/mozilla-l10n/firefox-l10n.git'
$localizationRevision = 'fd5b5ea72f4fbd51ea5356e8c07dd05c8e5b9fde'
if (-not (Test-Path -LiteralPath $LocalizationRoot)) {
    & git clone --no-checkout --depth 1 --filter=blob:none --sparse $localizationSource $LocalizationRoot
    if ($LASTEXITCODE -ne 0) { throw 'Localization checkout failed.' }
    & git -C $LocalizationRoot fetch --depth 1 origin $localizationRevision
    if ($LASTEXITCODE -ne 0) { throw 'Tested localization revision could not be fetched.' }
    & git -C $LocalizationRoot sparse-checkout set cs
    if ($LASTEXITCODE -ne 0) { throw 'Czech localization checkout failed.' }
    & git -C $LocalizationRoot checkout --detach $localizationRevision
    if ($LASTEXITCODE -ne 0) { throw 'Tested localization revision could not be checked out.' }
}
if ((& git -C $LocalizationRoot remote get-url origin) -ne $localizationSource) {
    throw 'Unexpected localization repository. Use the Mozilla firefox-l10n checkout.'
}
$actualRevision = (& git -C $LocalizationRoot rev-parse HEAD).Trim()
if ($actualRevision -ne $localizationRevision) {
    throw "Localization revision differs from the tested snapshot: $actualRevision. Review the update before packaging."
}
$overlayRoot = Join-Path $PSScriptRoot 'locales\cs'
foreach ($overlayFile in Get-ChildItem -LiteralPath $overlayRoot -File -Recurse) {
    $relativeName = $overlayFile.FullName.Substring($overlayRoot.Length + 1)
    $target = Join-Path (Join-Path $LocalizationRoot 'cs') $relativeName
    New-Item -ItemType Directory -Path (Split-Path $target) -Force | Out-Null
    Copy-Item -LiteralPath $overlayFile.FullName -Destination $target -Force
}
Write-Output "Czech resources prepared: $actualRevision"
