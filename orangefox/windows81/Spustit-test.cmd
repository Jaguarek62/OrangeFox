@echo off
setlocal
if not exist "%~dp0orangefox\orangefox.exe" (
    echo Extract the entire ZIP before starting this test.
    pause
    exit /b 1
)
set "orangefoxProfile=test-profile"
if /I "%~1"=="HWND" set "orangefoxProfile=test-profile-hwnd"
if /I "%~1"=="Device2" set "orangefoxProfile=test-profile-device2"
if not exist "%~dp0%orangefoxProfile%" mkdir "%~dp0%orangefoxProfile%"
if not exist "%~dp0%orangefoxProfile%" (
    echo Cannot create the test profile. Extract the ZIP to a writable folder.
    pause
    exit /b 1
)
if /I "%~1"=="HWND" >"%~dp0%orangefoxProfile%\user.js" echo user_pref^("gfx.webrender.dcomp-win.enabled", false^);
if /I "%~1"=="Device2" >"%~dp0%orangefoxProfile%\user.js" echo user_pref^("gfx.webrender.dcomp-win.force-device2", true^);
start "" "%~dp0orangefox\orangefox.exe" -no-remote -profile "%~dp0%orangefoxProfile%" about:8support
