# OrangeFox 0.1 Beta

![OrangeFox](browser/branding/orangefox/default128.png)

OrangeFox is an independent desktop browser based on Mozilla Firefox / Gecko.
OrangeFox 0.1 Beta includes its
Windows 8/8.1 compatibility patches, orange accents, Orangium dark theme,
lightweight new tab page and Windows shell integration.

This is an experimental project, maintained independently of Mozilla. It is not
an official Mozilla product.

## Updating OrangeFox

OrangeFox checks GitHub for updates automatically. It downloads a signed
update in the background and can finish installing it when you next restart
the browser. Open **Help → About OrangeFox** to check the update status.
An installation in Program Files may ask you for Windows administrator approval.

Older builds need a one-time installation from
[OrangeFox Releases](https://github.com/Jaguarek62/OrangeFox/releases) to
receive automatic updates.

## Beta diagnostics

OrangeFox Beta 4 enables technical diagnostics by default. OrangeFox shows a
notice at least 24 hours before the first report. Open `about:8support` and
clear **Send technical diagnostics** to stop sending.

Reports include a random installation ID, Windows and browser build numbers,
hardware categories, graphics driver versions and categorized graphics error
counts. They contain no browsing history, page addresses, names or file paths.
OrangeFox sends reports over HTTPS to its collector on Vercel, with at most
one report per installation per day. Reports are kept in private storage in
Frankfurt and deleted after 30 days. The GPU test on the same page saves its
separate detailed report locally.

## Branches

| Branch | Purpose | Status |
| --- | --- | --- |
| `win8-11` | OrangeFox 0.1 Beta for Windows 8 through Windows 11; default branch | Windows 8.1 compatibility work with limited hardware validation; further testing required |
| `vista-7` | Separate Windows Vista / Windows 7 compatibility development | Experimental starting point only; a working Vista/7 port is not available |

Both branches start from the same OrangeFox source baseline. The branch name
expresses the development target, not a guarantee that every OS or device has
passed testing. Windows 8 and Windows 10 require additional target testing.
Local build and browser checks were run on Windows 11. An earlier R3 build passed
a short hardware acceleration test on Windows 8.1; this does not validate every
feature or the final Beta installer on that OS. See the
[validation summary](orangefox/audit/VALIDATION.md).

## Upstream provenance

- Upstream repository: [mozilla-firefox/firefox](https://github.com/mozilla-firefox/firefox).
- Original OrangeFox base: [`a5df22d986d4b626f771b4f8885241941601c35c`](https://github.com/mozilla-firefox/firefox/commit/a5df22d986d4b626f771b4f8885241941601c35c).
- Current upstream snapshot: [`33abb900fc1646fef2e5ffed2d6b22e806ae10c1`](https://github.com/mozilla-firefox/firefox/commit/33abb900fc1646fef2e5ffed2d6b22e806ae10c1), 2026-11-11.
- Gecko and internal application version: `162.0a1` (development snapshot).
- OrangeFox product version: `0.1 Beta`.

The original history and Windows compatibility patches are retained. See the
[November update audit](orangefox/audit/UPDATE-20261111.md) for validation and
limitations of this snapshot. Firefox-compatible web and add-on
identifiers remain where required for compatibility. Alternative upstream
branding and third-party source are retained with their notices.

OrangeBlock is a bundled, user-disableable fork of uBlock Origin 1.76.0, with its
own identity and orange icons. It preserves an already active official uBlock
Origin installation. Attribution, GPL terms and complete upstream source are
included; see [OrangeBlock source information](orangefox/third_party/orangeblock/README.md).

## Build from source

Follow the upstream [Windows build prerequisites](https://firefox-source-docs.mozilla.org/setup/windows_build.html)
and use a MozillaBuild shell. The checked-in configuration selects OrangeFox
branding, `obj-orangefox`, an offline installer and automatic updates.

From the checkout root in that shell:

```bash
cp mozconfig.orangefox .mozconfig
python3 mach bootstrap --application-choice browser
python3 mach build
```

This requires a native build: an upstream artifact build cannot include the
OrangeFox C++ and Rust compatibility patches. For a Windows 8/8.1 package, prepare
compatible Microsoft redistributables after building with
[Prepare-Windows81Runtime.ps1](orangefox/Prepare-Windows81Runtime.ps1), then run
`python3 mach package`. Supply the script's required `VCRuntimeDirectory` from
your own licensed Microsoft toolchain; runtime binaries are not stored here.

For Czech resources, run
[Prepare-Localization.ps1](orangefox/Prepare-Localization.ps1) from PowerShell.
It pins Mozilla's Czech localization snapshot and applies the OrangeFox overlay.
Multilocale packaging also requires the upstream chrome locale targets and
`MOZ_CHROME_MULTILOCALE="en-US cs"`; see the
[Beta implementation notes](orangefox/audit/ORANGEFOX-01-BETA.md).

The automatic updater is disabled. Updates must be installed manually from a
trusted source. The repository includes no release signing keys or update service.

## Development and diagnostics

- [Contributing](CONTRIBUTING.md) and [security reporting](SECURITY.md).
- [OrangeFox implementation and branding notes](README.orangefox.md).
- [Windows 8/8.1 compatibility audit](orangefox/audit/WINDOWS-8-AUDIT.md).
- [DirectComposition capability detection and D3D11 fallback](orangefox/audit/DIRECTCOMPOSITION-WINDOWS81.md).
- [Windows integration](orangefox/audit/WINDOWS81-INTEGRATION.md).
- [Windows 8.1 hardware test instructions](orangefox/windows81/README.md).

Use [OrangeFox Issues](https://github.com/Jaguarek62/OrangeFox/issues) for community
bug reports. Review diagnostic reports before sharing them: `about:8support` and
the collection scripts include system and graphics information. Local profiles,
raw machine reports, build output and credentials do not belong in source commits.

## Licensing and attribution

Preserve [LICENSE](LICENSE), [AUTHORS](AUTHORS), the full
[license notice sources](toolkit/content/license.html.mako), the
[MPL 2.0 text](toolkit/content/licenses/mpl.html), file headers and third-party
licenses throughout this tree. Mozilla code is subject to the Mozilla Public
License 2.0 and other licenses identified in those notices; this is not a blanket
relicensing of the repository. Mozilla and Firefox trademarks remain their
owners' property. OrangeFox does not claim rights to those trademarks or imply
Mozilla endorsement.

The original [Mozilla README](orangefox/upstream/README.mozilla.md) and
[Mozilla security policy](orangefox/upstream/SECURITY.mozilla.md) are preserved
for upstream reference. The OrangeFox security policy governs this fork.
