# OrangeFox 0.1 Beta

![OrangeFox](browser/branding/orangefox/default128.png)

OrangeFox is an independent desktop browser based on Mozilla Firefox / Gecko,
with orange accents, the Orangium dark theme, a lightweight new tab page and
Windows shell integration. It is not an official Mozilla product.

## Windows support

- **Primary supported configuration:** Windows 8.1 with all Microsoft updates
  released through its end of support installed.
- **Best effort:** Windows Vista through Windows 8.0.
- **Vista / Windows 7 port:** work in progress on `vista-7`.

| Branch | Purpose |
| --- | --- |
| `win8-11` | Main OrangeFox development for Windows 8 through Windows 11 |
| `vista-7` | Separate compatibility development for Windows Vista and Windows 7 |

## Build from source

Use a modern Windows build host and follow the upstream
[Windows prerequisites](https://firefox-source-docs.mozilla.org/setup/windows_build.html).
From a MozillaBuild shell:

```bash
cp mozconfig.orangefox .mozconfig
python3 mach bootstrap --application-choice browser
python3 mach build
```

For Windows 7 SP1 x64 development, use the
[Windows 7 build instructions](orangefox/windows7/README.md).

Before packaging for Windows 8/8.1, run
[Prepare-Windows81Runtime.ps1](orangefox/Prepare-Windows81Runtime.ps1) with the
Microsoft redistributables from your toolchain, then run `python3 mach package`.
For Czech resources, use
[Prepare-Localization.ps1](orangefox/Prepare-Localization.ps1) and the
[multilocale instructions](orangefox/audit/ORANGEFOX-01-BETA.md#localization).
The automatic updater is disabled; updates are installed manually.

## Documentation

- [Contributing](CONTRIBUTING.md) and [security reporting](SECURITY.md).
- [Branding](README.orangefox.md) and [product features](orangefox/audit/ORANGEFOX-01-BETA.md).
- [Windows compatibility](orangefox/audit/WINDOWS-8-AUDIT.md).
- [DirectComposition](orangefox/audit/DIRECTCOMPOSITION-WINDOWS81.md) and
  [Windows integration](orangefox/audit/WINDOWS81-INTEGRATION.md).
- [Windows diagnostics](orangefox/windows81/README.md).

Report bugs through [OrangeFox Issues](https://github.com/Jaguarek62/OrangeFox/issues).

## Upstream and licensing

Based on [Mozilla Firefox](https://github.com/mozilla-firefox/firefox) at
[`a5df22d986d4b626f771b4f8885241941601c35c`](https://github.com/mozilla-firefox/firefox/commit/a5df22d986d4b626f771b4f8885241941601c35c),
with Gecko `161.0a1`. Firefox-compatible web and add-on identifiers are retained.

Preserve [LICENSE](LICENSE), [AUTHORS](AUTHORS), file headers and the
[third-party license notices](toolkit/content/license.html.mako).
Mozilla code is covered by [MPL 2.0](toolkit/content/licenses/mpl.html) and the
other licenses identified in the source. Mozilla and Firefox trademarks remain
their owners' property.

The original [Mozilla README](orangefox/upstream/README.mozilla.md) and
[security policy](orangefox/upstream/SECURITY.mozilla.md) are preserved for reference.
