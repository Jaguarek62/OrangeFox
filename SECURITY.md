# OrangeFox security policy

OrangeFox is an independent experimental browser based on Firefox / Gecko.
OrangeFox 0.1 Beta on `win8-11` is the current development line. `vista-7` is
experimental compatibility development and is not a supported, working Vista/7
release. Neither branch has a guaranteed security support lifetime.

The initial source release is based on Gecko `161.0a1` at the revision recorded
in [README.md](README.md). Publishing this snapshot does not establish that it
contains every subsequent upstream security fix. The automatic updater is
disabled, so users must obtain and install updates manually.

## Report a vulnerability privately

Use GitHub's private vulnerability reporting for this repository:
[Report a vulnerability](https://github.com/Jaguarek62/OrangeFox/security/advisories/new).
The repository's Security tab also provides this entry point. If it is
unavailable, do not post exploit details or private data in a public issue.

Include the affected branch and version, a minimal reproduction, expected and
actual behavior, and the impact. Remove credentials, browsing history, personal
paths and unrelated system information from attachments. Keep exploit details
private while the report is assessed.

OrangeFox does not operate a bug bounty program or promise a response deadline.
Mozilla's bounty programs do not automatically cover OrangeFox-specific changes.

## Shared upstream issues

If the issue affects unmodified Firefox / Gecko, use Mozilla's
[security reporting process](https://www.mozilla.org/security/).
The original [Mozilla security policy](orangefox/upstream/SECURITY.mozilla.md) is
preserved for reference. Coordinate any downstream report privately rather than
publishing details of an unresolved upstream issue.

See [LICENSE](LICENSE) and the in-tree license notices for the terms covering
Mozilla and third-party source. This policy does not change those terms.
