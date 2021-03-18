@echo off

setlocal

set any_errors=0
if not defined mingw_dir (echo Please set mingw_dir >&2 && set any_errors=1)
if not defined rack_sdk_dir (echo Please set rack_sdk_dir >&2 && set any_errors=1)
if "%any_errors%"=="1" goto fail

set my_plugin_dir=%~dp0
set my_plugin_dir_mingw=%my_plugin_dir:\=/%
set rack_sdk_dir_mingw=%rack_sdk_dir:\=/%

@echo on

%mingw_dir%\usr\bin\env.exe RACK_DIR=%rack_sdk_dir_mingw% MSYSTEM=MINGW64 /usr/bin/bash -l -c "cd %my_plugin_dir_mingw% && make %*"
if errorlevel 1 goto fail

goto eof

:fail
echo %~nx0 Exiting with status 1 due to errors
exit /b 1

:eof
