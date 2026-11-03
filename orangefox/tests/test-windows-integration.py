#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import argparse
import configparser
import re
import shutil
import subprocess
import uuid
import winreg
from pathlib import Path

REGISTRY = r"""
Var TestCU
Var TestLM
Var TestCR
Var TestFailures
!macro FixtureInit PREFIX
Function ${PREFIX}FixtureInit
  !insertmacro OpenFixtureHive "CU" $TestCU
  !insertmacro OpenFixtureHive "LM" $TestLM
  !insertmacro OpenFixtureHive "CR" $TestCR
  System::Call 'advapi32::RegOverridePredefKey(p 0x80000001, p $TestCU)i.r0'
  IntCmp $0 0 +3
  SetErrorLevel 99
  Quit
  System::Call 'advapi32::RegOverridePredefKey(p 0x80000002, p $TestLM)i.r0'
  IntCmp $0 0 +3
  SetErrorLevel 99
  Quit
  System::Call 'advapi32::RegOverridePredefKey(p 0x80000000, p $TestCR)i.r0'
  IntCmp $0 0 +3
  SetErrorLevel 99
  Quit
  StrCpy $TestFailures 0
  StrCpy $AppUserModelID "LAB-A"
  StrCpy $RegHive "HKCU"
  StrCpy $INSTDIR "$EXEDIR\app-a"
  SetShellVarContext current
FunctionEnd
Function ${PREFIX}FixtureRestore
  System::Call 'advapi32::RegOverridePredefKey(p 0x80000000, p 0)'
  System::Call 'advapi32::RegOverridePredefKey(p 0x80000001, p 0)'
  System::Call 'advapi32::RegOverridePredefKey(p 0x80000002, p 0)'
  System::Call 'advapi32::RegCloseKey(p $TestCU)'
  System::Call 'advapi32::RegCloseKey(p $TestLM)'
  System::Call 'advapi32::RegCloseKey(p $TestCR)'
FunctionEnd
!macroend
!macro OpenFixtureHive NAME OUTPUT
  System::Call 'advapi32::RegCreateKeyExW(p 0x80000001, w "${FIXTURE_ROOT}\${NAME}", i 0, p 0, i 0, i 0xF003F, p 0, *p.r1, p 0)i.r0'
  IntCmp $0 0 +3
  SetErrorLevel 99
  Quit
  StrCpy ${OUTPUT} $1
!macroend
!macro AssertValue ROOT KEY NAME EXPECTED LABEL
  ClearErrors
  ReadRegStr $R9 ${ROOT} "${KEY}" "${NAME}"
  ${IfNot} ${Errors}
  ${AndIf} $R9 == "${EXPECTED}"
    WriteINIStr "$EXEDIR\results.ini" "checks" "${LABEL}" "PASS"
  ${Else}
    WriteINIStr "$EXEDIR\results.ini" "checks" "${LABEL}" "FAIL: $R9"
    IntOp $TestFailures $TestFailures + 1
  ${EndIf}
!macroend
!insertmacro FixtureInit ""
!insertmacro FixtureInit "un."
Function .onInit
  Call FixtureInit
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} "$R0" "/conflict" $R1
  ${IfNot} ${Errors}
    StrCpy $INSTDIR "$EXEDIR\firefox-sentinel"
    Call CheckInstallDirectoryIdentity
    SetErrorLevel 98
    Quit
  ${EndIf}
FunctionEnd
Function un.onInit
  Call un.FixtureInit
FunctionEnd
"""

INSTALL = r"""
  CreateDirectory "$INSTDIR\uninstall"
  FileOpen $0 "$INSTDIR\orangefox.exe" w
  FileClose $0
  FileOpen $0 "$INSTDIR\uninstall\helper.exe" w
  FileClose $0
  WriteRegStr HKCU "Software\Classes\FirefoxHTML-SENTINEL\DefaultIcon" "" "Firefox icon sentinel"
  WriteRegStr HKCU "Software\Classes\Firefox.URL" "" "Firefox shim sentinel"
  WriteRegStr HKCU "Software\Google\Chrome\NativeMessagingHosts\org.mozilla.firefox_bridge_nmh" "" "Firefox host sentinel"
  WriteRegStr HKCU "Software\Google\Chrome\NativeMessagingHosts\org.orangefox.orangefox_bridge_nmh" "OrangeFoxInstallDirectory" "$INSTDIR"
  WriteRegStr HKCU "Software\Google\Chrome\NativeMessagingHosts\org.orangefox.orangefox_bridge_nmh_dev" "OrangeFoxInstallDirectory" "$EXEDIR\app-b"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Firefox-SENTINEL" "" "Firefox registration sentinel"
  WriteRegStr HKCU "Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice" "ProgId" "FirefoxURL-SENTINEL"
  WriteRegStr HKCU "Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice" "Hash" "User decision sentinel"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.html\UserChoice" "ProgId" "FirefoxHTML-SENTINEL"
  WriteRegStr HKCR ".html" "" "FirefoxHTML-SENTINEL"
  ${SetStartMenuInternet} "HKCU"
  ${SetHandlers}
  !insertmacro AssertValue HKCU "Software\Clients\StartMenuInternet\OrangeFox-LAB-A\Capabilities\FileAssociations" ".html" "OrangeFoxHTML-LAB-A" "first-html"
  !insertmacro AssertValue HKCU "Software\Classes\OrangeFoxURL-LAB-A\shell\open\command" "" '$\"$INSTDIR\orangefox.exe$\" -osint -url $\"%1$\"' "first-command"
  ${SetStartMenuInternet} "HKCU"
  ${SetHandlers}
  !insertmacro AssertValue HKCU "Software\RegisteredApplications" "OrangeFox-LAB-A" "Software\Clients\StartMenuInternet\OrangeFox-LAB-A\Capabilities" "reinstall-registration"
  WriteRegStr HKCU "Software\Classes\OrangeFoxURL-LAB-A\shell\open\command" "" "stale command"
  ${SetStartMenuInternet} "HKCU"
  ${SetHandlers}
  !insertmacro AssertValue HKCU "Software\Classes\OrangeFoxURL-LAB-A\shell\open\command" "" '$\"$INSTDIR\orangefox.exe$\" -osint -url $\"%1$\"' "repair-command"
  ${UpdateProtocolHandlers}
  ${FixClassKeys}
  ${RemoveDeprecatedKeys}
  !insertmacro AssertValue HKCU "Software\Classes\Firefox.URL" "" "Firefox shim sentinel" "preserve-firefox-shim"
  !insertmacro AssertValue HKCR ".html" "" "FirefoxHTML-SENTINEL" "preserve-class-default"
  !insertmacro AssertValue HKCU "Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice" "Hash" "User decision sentinel" "preserve-userchoice-hash"
  StrCpy $AppUserModelID "LAB-B"
  StrCpy $INSTDIR "$EXEDIR\app-b"
  CreateDirectory "$INSTDIR\uninstall"
  FileOpen $0 "$INSTDIR\orangefox.exe" w
  FileClose $0
  ${SetStartMenuInternet} "HKCU"
  ${SetHandlers}
  !insertmacro AssertValue HKCU "Software\Clients\StartMenuInternet\OrangeFox-LAB-A\Capabilities\FileAssociations" ".html" "OrangeFoxHTML-LAB-A" "preserve-other-install"
  StrCpy $AppUserModelID "LAB-C"
  StrCpy $INSTDIR "$EXEDIR\app-c"
  CreateDirectory "$INSTDIR"
  FileOpen $0 "$INSTDIR\orangefox.exe" w
  FileClose $0
  SetShellVarContext all
  ${SetStartMenuInternet} "HKLM"
  ${SetHandlers}
  !insertmacro AssertValue HKLM "Software\Clients\StartMenuInternet\OrangeFox-LAB-C\Capabilities\FileAssociations" ".html" "OrangeFoxHTML-LAB-C" "all-users-capabilities"
  !insertmacro AssertValue HKLM "Software\Classes\OrangeFoxHTML-LAB-C\DefaultIcon" "" "$INSTDIR\orangefox.exe,${IDI_DOCUMENT_ZERO_BASED}" "all-users-own-icon"
  SetShellVarContext current
  WriteINIStr "$EXEDIR\results.ini" "summary" "installFailures" "$TestFailures"
  WriteUninstaller "$EXEDIR\fixture-uninstall.exe"
  Call FixtureRestore
  ExecWait '$\"$EXEDIR\fixture-uninstall.exe$\" /S _?=$EXEDIR\app-a' $0
  SetErrorLevel $0
"""

UNINSTALL = r"""
  !insertmacro RemoveOrangeFoxBridgeHosts
  ${un.RegCleanAppHandler} "OrangeFoxHTML-LAB-A"
  ${un.RegCleanAppHandler} "OrangeFoxPDF-LAB-A"
  ${un.RegCleanAppHandler} "OrangeFoxURL-LAB-A"
  ${un.RegCleanFileHandler} ".html" "OrangeFoxHTML-LAB-A"
  DeleteRegKey HKCU "Software\Clients\StartMenuInternet\OrangeFox-LAB-A"
  DeleteRegValue HKCU "Software\RegisteredApplications" "OrangeFox-LAB-A"
  !insertmacro AssertValue HKCU "Software\Classes\FirefoxHTML-SENTINEL\DefaultIcon" "" "Firefox icon sentinel" "uninstall-preserve-firefox-icon"
  !insertmacro AssertValue HKCU "Software\Google\Chrome\NativeMessagingHosts\org.mozilla.firefox_bridge_nmh" "" "Firefox host sentinel" "uninstall-preserve-firefox-native-host"
  !insertmacro AssertValue HKCU "Software\Google\Chrome\NativeMessagingHosts\org.orangefox.orangefox_bridge_nmh_dev" "OrangeFoxInstallDirectory" "$EXEDIR\app-b" "uninstall-preserve-other-native-host"
  ClearErrors
  ReadRegStr $0 HKCU "Software\Google\Chrome\NativeMessagingHosts\org.orangefox.orangefox_bridge_nmh" "OrangeFoxInstallDirectory"
  ${If} ${Errors}
    WriteINIStr "$EXEDIR\results.ini" "checks" "uninstall-remove-own-native-host" "PASS"
  ${Else}
    WriteINIStr "$EXEDIR\results.ini" "checks" "uninstall-remove-own-native-host" "FAIL"
    IntOp $TestFailures $TestFailures + 1
  ${EndIf}
  !insertmacro AssertValue HKCU "Software\Clients\StartMenuInternet\Firefox-SENTINEL" "" "Firefox registration sentinel" "uninstall-preserve-firefox-registration"
  !insertmacro AssertValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.html\UserChoice" "ProgId" "FirefoxHTML-SENTINEL" "uninstall-preserve-userchoice"
  !insertmacro AssertValue HKCU "Software\Clients\StartMenuInternet\OrangeFox-LAB-B\Capabilities\FileAssociations" ".html" "OrangeFoxHTML-LAB-B" "uninstall-preserve-other-install"
  !insertmacro AssertValue HKLM "Software\Clients\StartMenuInternet\OrangeFox-LAB-C\Capabilities\FileAssociations" ".html" "OrangeFoxHTML-LAB-C" "uninstall-preserve-all-users-install"
  ClearErrors
  ReadRegStr $0 HKCU "Software\Classes\OrangeFoxHTML-LAB-A\shell\open\command" ""
  ${If} ${Errors}
    WriteINIStr "$EXEDIR\results.ini" "checks" "uninstall-remove-own-progid" "PASS"
  ${Else}
    WriteINIStr "$EXEDIR\results.ini" "checks" "uninstall-remove-own-progid" "FAIL"
    IntOp $TestFailures $TestFailures + 1
  ${EndIf}
  WriteINIStr "$EXEDIR\results.ini" "summary" "uninstallFailures" "$TestFailures"
  Call un.FixtureRestore
  SetErrorLevel $TestFailures
"""


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--stage", type=Path, required=True)
    parser.add_argument("--makensis", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    lab = args.output.resolve()
    if lab.exists():
        parser.error("Use a new output directory")
    shutil.copytree(args.stage, lab)
    source = (lab / "uninstaller.nsi").read_text(encoding="utf-8")
    source = source.replace("Function .onInit\n", "Function OriginalOnInit\n")
    source = source.replace("Function un.onInit\n", "Function un.OriginalOnInit\n")
    source = source.replace('OutFile "helper.exe"', 'OutFile "fixture.exe"')
    installer = (lab / "installer.nsi").read_text(encoding="utf-8")
    identity_guard = re.search(
        r"Function CheckInstallDirectoryIdentity\n.*?FunctionEnd", installer, re.DOTALL
    ).group()
    fixture_root = "Software\\OrangeFoxIntegrationTests\\" + uuid.uuid4().hex
    source = f'!define FIXTURE_ROOT "{fixture_root}"\n' + source
    source = source.replace(
        'Section ""\nSectionEnd',
        identity_guard + "\n" + REGISTRY + '\nSection ""\n' + INSTALL + "\nSectionEnd",
    )
    start = source.index('Section "Uninstall"')
    end = source.index("SectionEnd", start)
    source = source[:start] + 'Section "Uninstall"\n' + UNINSTALL + "\n" + source[end:]
    (lab / "fixture.nsi").write_text(source, encoding="utf-8")
    with (lab / "compile.log").open("w", encoding="utf-8") as log:
        subprocess.run(
            [str(args.makensis.resolve()), "/V2", "fixture.nsi"],
            cwd=lab,
            stdout=log,
            stderr=subprocess.STDOUT,
            check=True,
        )
    subprocess.run([str(lab / "fixture.exe"), "/S"], cwd=lab, check=True, timeout=60)
    results = configparser.ConfigParser()
    results.read(lab / "results.ini", encoding="utf-8-sig")
    checks = dict(results["checks"])
    assert checks and all(value == "PASS" for value in checks.values()), checks
    assert all(value == "0" for value in results["summary"].values())
    sentinel = lab / "firefox-sentinel" / "firefox.exe"
    sentinel.parent.mkdir()
    sentinel.write_bytes(b"Firefox must remain intact")
    refusal = subprocess.run(
        [str(lab / "fixture.exe"), "/S", "/conflict"], cwd=lab, timeout=60, check=False
    )
    assert refusal.returncode == 2, refusal.returncode
    assert sentinel.read_bytes() == b"Firefox must remain intact"
    print(
        f"NSIS isolated registry lifecycle and directory guard: {len(checks) + 1} PASS, 0 FAIL"
    )

    def remove_fixture(key):
        with winreg.OpenKey(
            winreg.HKEY_CURRENT_USER, key, 0, winreg.KEY_ALL_ACCESS
        ) as handle:
            while winreg.QueryInfoKey(handle)[0]:
                remove_fixture(key + "\\" + winreg.EnumKey(handle, 0))
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, key)

    assert fixture_root.startswith("Software\\OrangeFoxIntegrationTests\\")
    remove_fixture(fixture_root)
    print("Temporary registry fixture removed; host defaults and pins untouched")


if __name__ == "__main__":
    main()
