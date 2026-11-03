#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import ctypes
import re
import shutil
import struct
from ctypes import wintypes
from pathlib import Path


def block(name, value=b"", children=(), text=False):
    key = (name + "\0").encode("utf-16-le")
    data = bytearray(
        struct.pack("HHH", 0, len(value) // 2 if text else len(value), int(text)) + key
    )
    data.extend(b"\0" * (-len(data) % 4))
    data.extend(value)
    for child in children:
        data.extend(b"\0" * (-len(data) % 4))
        data.extend(child)
    struct.pack_into("H", data, 0, len(data))
    return bytes(data)


def main():
    root = Path(__file__).resolve().parent.parent
    version_name = (root / "browser/config/version.txt").read_text().strip()
    product_version = re.search(
        r'pref\("orangefox.product.version", "([^"]+)"\)',
        (root / "browser/branding/orangefox/pref/firefox-branding.js").read_text(),
    ).group(1)
    version = tuple(
        int(value or 0)
        for value in re.fullmatch(r"(\d+)\.(\d+)(?:\.(\d+))?.*", version_name).groups()
    ) + (0,)
    source = root / "other-licenses/7zstub/firefox/7zSD.Win32.sfx"
    target = root / "browser/branding/orangefox/sfx/7zSD.Win32.sfx"
    target.parent.mkdir(exist_ok=True)
    shutil.copyfile(source, target)
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.BeginUpdateResourceW.argtypes = [wintypes.LPCWSTR, wintypes.BOOL]
    kernel.BeginUpdateResourceW.restype = wintypes.HANDLE
    kernel.UpdateResourceW.argtypes = [
        wintypes.HANDLE,
        ctypes.c_void_p,
        ctypes.c_void_p,
        wintypes.WORD,
        ctypes.c_void_p,
        wintypes.DWORD,
    ]
    kernel.UpdateResourceW.restype = wintypes.BOOL
    kernel.EndUpdateResourceW.argtypes = [wintypes.HANDLE, wintypes.BOOL]
    kernel.EndUpdateResourceW.restype = wintypes.BOOL
    kernel.LoadLibraryExW.argtypes = [wintypes.LPCWSTR, wintypes.HANDLE, wintypes.DWORD]
    kernel.LoadLibraryExW.restype = wintypes.HMODULE
    names_callback = ctypes.WINFUNCTYPE(
        wintypes.BOOL,
        wintypes.HMODULE,
        ctypes.c_void_p,
        ctypes.c_void_p,
        ctypes.c_ssize_t,
    )
    language_callback = ctypes.WINFUNCTYPE(
        wintypes.BOOL,
        wintypes.HMODULE,
        ctypes.c_void_p,
        ctypes.c_void_p,
        wintypes.WORD,
        ctypes.c_ssize_t,
    )
    kernel.EnumResourceNamesW.argtypes = [
        wintypes.HMODULE,
        ctypes.c_void_p,
        names_callback,
        ctypes.c_ssize_t,
    ]
    kernel.EnumResourceLanguagesW.argtypes = [
        wintypes.HMODULE,
        ctypes.c_void_p,
        ctypes.c_void_p,
        language_callback,
        ctypes.c_ssize_t,
    ]
    kernel.FreeLibrary.argtypes = [wintypes.HMODULE]
    module = kernel.LoadLibraryExW(str(source), None, 0x22)
    if not module:
        raise ctypes.WinError(ctypes.get_last_error())
    resources = []

    @language_callback
    def language_found(module, kind, name, language, parameter):
        resources.append((kind, name, language))
        return True

    @names_callback
    def name_found(module, kind, name, parameter):
        if name > 0xFFFF:
            raise ValueError("Unexpected named icon/version resource")
        kernel.EnumResourceLanguagesW(module, kind, name, language_found, 0)
        return True

    for kind in (3, 14, 16):
        kernel.EnumResourceNamesW(module, kind, name_found, 0)
    kernel.FreeLibrary(module)
    update = kernel.BeginUpdateResourceW(str(target), False)
    if not update:
        raise ctypes.WinError(ctypes.get_last_error())

    def put(kind, name, language, data):
        if not kernel.UpdateResourceW(
            update, kind, name, language, data, len(data) if data else 0
        ):
            raise ctypes.WinError(ctypes.get_last_error())

    try:
        for kind, name, language in resources:
            put(kind, name, language, None)
        icon = (root / "browser/branding/orangefox/firefox.ico").read_bytes()
        reserved, kind, count = struct.unpack_from("HHH", icon)
        assert reserved == 0 and kind == 1
        group = bytearray(struct.pack("HHH", 0, 1, count))
        for index in range(count):
            entry = icon[6 + index * 16 : 22 + index * 16]
            size, offset = struct.unpack_from("II", entry, 8)
            put(3, index + 1, 1033, icon[offset : offset + size])
            group.extend(entry[:12] + struct.pack("H", index + 1))
        put(14, 1, 1033, bytes(group))
        major_minor = version[0] << 16 | version[1]
        patch_build = version[2] << 16 | version[3]
        fixed = struct.pack(
            "13I",
            0xFEEF04BD,
            0x10000,
            major_minor,
            patch_build,
            major_minor,
            patch_build,
            0x3F,
            0,
            0x40004,
            1,
            0,
            0,
            0,
        )
        values = {
            "CompanyName": "OrangeFox",
            "FileDescription": "OrangeFox Installer",
            "FileVersion": ".".join(map(str, version)),
            "ProductName": "OrangeFox",
            "ProductVersion": product_version,
            "OriginalFilename": "OrangeFoxSFX.exe",
            "LegalCopyright": "Mozilla; OrangeFox branding",
        }
        table = block(
            "040904B0",
            children=[
                block(key, (value + "\0").encode("utf-16-le"), text=True)
                for key, value in values.items()
            ],
        )
        version = block(
            "VS_VERSION_INFO",
            fixed,
            [
                block("StringFileInfo", children=[table]),
                block(
                    "VarFileInfo",
                    children=[block("Translation", struct.pack("HH", 1033, 1200))],
                ),
            ],
        )
        put(16, 1, 1033, version)
        if not kernel.EndUpdateResourceW(update, False):
            raise ctypes.WinError(ctypes.get_last_error())
        update = None
    finally:
        if update:
            kernel.EndUpdateResourceW(update, True)
    print(target)


if __name__ == "__main__":
    main()
