# Contributing to OrangeFox

OrangeFox is an independent Firefox / Gecko fork. Use
[OrangeFox Issues](https://github.com/Jaguarek62/OrangeFox/issues) for downstream
bugs and proposals. Do not automatically report OrangeFox-specific regressions
to Mozilla. If a problem also reproduces in unmodified Firefox, follow Mozilla's
upstream contribution process with a reduced test case.

## Choose a branch

- Target `win8-11` for current OrangeFox Beta fixes and Windows 8/8.1 through
  Windows 11 development.
- Target `vista-7` for separate Vista / Windows 7 compatibility work. This branch
  is experimental and does not yet provide a working port.

Keep patches focused and explain the triggering problem, resulting behavior and
validation. Preserve upstream provenance and licensing. Do not rewrite shared
history or force-push the long-lived branches. Gecko updates need separate review
and testing; do not mix them into unrelated compatibility changes.

## Build and check changes

Start with the [build instructions](README.md#build-from-source) and read the
applicable `AGENTS.md` and component guidance. In a configured MozillaBuild shell,
use the relevant commands for your change:

```bash
python3 mach build
python3 mach test --auto
python3 mach lint -l codespell -l file-whitespace -l trojan-source README.md CONTRIBUTING.md SECURITY.md
```

Select focused tests where possible and use headless browser tests when
appropriate. Redirect slow command output to a local file under `artifacts/`.
Record the OS, test scope and limitations in the pull request. A simulated OS
version, successful build or PE import audit does not prove execution on the
actual target system.

## Windows compatibility

Preserve the functioning WebRender, GPU sandbox and hardware D3D11 HWND fallback.
Detect the COM interfaces, methods and device capabilities a graphics path needs;
do not infer all DirectComposition support from the Windows version alone.
Distinguish Windows 8/8.1 WinRT APIs from newer Windows 10/11 APIs instead of
disabling WinRT globally.

Preserve OrangeFox's own install directories, ProgIDs, capabilities,
AppUserModelID, icons and shortcuts. Respect system UI and user choices for
default applications and file associations; never forcibly rewrite `UserChoice`.
Test installation, repair, coexistence with Firefox and uninstall when changing
Windows registration code.

## Files and privacy

Commit source, tests, build configuration and legitimate branding assets.
Keep local profiles, cookies, key databases, credentials, raw machine reports,
search caches, object directories and packaged binaries out of Git. Review
`git diff --cached` and the new file list before committing. Do not add blanket
ignore rules for certificate or binary extensions: upstream test fixtures and
installer inputs legitimately use them.

Keep existing Mozilla and third-party notices. Do not publish private information
or security-sensitive reproduction details in issues; use the
[security reporting process](SECURITY.md).
