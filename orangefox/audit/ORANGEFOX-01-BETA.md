# OrangeFox 0.1 Beta

OrangeFox adds the Orangium dark theme, orange accents, a compact tab bar and
a lightweight new tab page to Firefox / Gecko 161.

The new tab page uses the default search engine, bookmark shortcuts and saved
background choices. It contains no advertising, news feeds or AI modules.
The product version is separate from Gecko's internal version.

## Localization

The default language follows Windows. English and Czech are available through
the localization helper; an existing profile's explicit language choice takes
precedence.

Prepare Czech resources from PowerShell:

```powershell
.\orangefox\Prepare-Localization.ps1
```

After the native build, run the locale and packaging targets in MozillaBuild:

```bash
export MOZ_CHROME_MULTILOCALE="en-US cs"
python3 mach build chrome-cs
python3 mach package
```

The helper pins Mozilla's Czech translation and applies the OrangeFox overlay.
Missing strings fall back to English.

## Codecs

On Windows 8/8.1, codec information explains that installing HEVC/AV1 extensions
through Microsoft Store is unavailable. Available decoders and hardware
acceleration continue to follow the system's capabilities.
