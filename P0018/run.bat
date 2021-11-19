@echo off

setlocal

set self_name=%~nx0

call make.bat
if errorlevel 1 goto build_failed

build\Debug\sgtatool.exe
goto eof

:build_failed
echo %self_name%: Build failed; can't run. >&2
exit /B 1

:eof
