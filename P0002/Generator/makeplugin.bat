@echo off

set here_win=%~dp0
set here_mingw=/%here_win%
set here_mingw=%here_mingw:C:\=c/%
set here_mingw=%here_mingw:D:\=d/%
set here_mingw=%here_mingw:E:\=e/%
set here_mingw=%here_mingw:\=/%
set rack_sdk_dir_mingw=/d/apps/Rack-SDK

echo Here (win):   %here_win%
echo Here (mingw): %here_mingw%

set plugin_dir_win=%here_win%\temp\generated-plugin
set plugin_dir_mingw=%here_mingw%/temp/generated-plugin
rm -rf "%plugin_dir%"


cargo run
if errorlevel 1 (echo Cargo run failed >&2 && goto fail)

C:\apps\msys64\usr\bin\env.exe MSYSTEM=MINGW64 /usr/bin/bash -l -c "cd %plugin_dir_mingw% && make install"
