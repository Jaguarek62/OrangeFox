@echo off
setlocal
if not exist "%~dp0results" mkdir "%~dp0results"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start-HardwareTest.ps1" -OutputDirectory "%~dp0results"
set "MOZ_LOG=timestamp,ChildProcessLifecycle:5,SandboxBroker:5"
set "MOZ_LOG_FILE=%~dp0results\orangefox-startup.log"
call "%~dp0Spustit-test.cmd"
