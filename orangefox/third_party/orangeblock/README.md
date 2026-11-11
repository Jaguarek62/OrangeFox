# OrangeBlock

OrangeBlock is OrangeFox's bundled fork of uBlock Origin 1.76.0 by Raymond Hill
and contributors. It is not an official uBlock Origin release. The filtering
engine and its upstream notices are preserved. OrangeFox changes the name and
extension ID and manages extension code updates with browser updates. Upstream
filter-list updates remain enabled.

The extension is installed from the application's built-in add-on location.
Users can disable it in Add-ons Manager. Disabling it survives a browser restart;
the package does not relax signature requirements for other extensions.
If an existing profile already has active official uBlock Origin, OrangeBlock
starts disabled and the existing extension and its settings are preserved.

Runtime source and third-party notices are in
`browser/extensions/orangeblock/extension/`, including `LICENSE.txt`.
The complete upstream source archive is `uBlock-Origin-1.76.0-source.zip`.
Installed packages carry this material in `browser/distribution/orangeblock-source`.
`UPSTREAM.json` records the source and upstream package hashes. OrangeFox's
packaging changes are in `orangefox/Update-OrangeBlock.py` and the browser's
build/startup integration. GPL-3.0-or-later applies to the extension; the browser
retains its existing licenses.

To reproduce the vendored extension, obtain the pinned source archive and
`uBlock0_1.76.0.firefox.signed.xpi` from
<https://github.com/gorhill/uBlock/releases/tag/1.76.0>, then run:

```sh
python3 orangefox/Update-OrangeBlock.py --xpi /path/to/upstream.xpi --source /path/to/upstream-source.zip
```

The script rejects inputs whose SHA-256 hashes differ from the pinned originals.
Mozilla's upstream XPI signature covers the original package only. OrangeBlock
does not claim to retain that signature after modification.
