@echo off

setlocal

set mingw_dir=C:\apps\msys64
set here_win=%~dp0.
set here_mingw=/%here_win%
set here_mingw=%here_mingw:C:\=c/%
set here_mingw=%here_mingw:D:\=d/%
set here_mingw=%here_mingw:E:\=e/%
set here_mingw=%here_mingw:\=/%
set rack_sdk_dir_mingw=/d/apps/Rack-SDK

echo Here (win):   %here_win%
echo Here (mingw): %here_mingw%

set vcv_plugin_template_dir_win=%here_win%\vcv-plugin-template
set vcv_plugin_template_dir_mingw=%here_mingw%/vcv-plugin-template

set vcv_plugin_dir_win=%here_win%\target\vcv-plugin
set vcv_plugin_dir_mingw=%here_mingw%/target/vcv-plugin

mkdir %here_win%\target

%mingw_dir%\usr\bin\env.exe MSYSTEM=MINGW64 /usr/bin/bash -l -c "rm -rf %vcv_plugin_dir_mingw%"
%mingw_dir%\usr\bin\env.exe MSYSTEM=MINGW64 /usr/bin/bash -l -c "cp -r %vcv_plugin_template_dir_mingw% %vcv_plugin_dir_mingw%"

cd generator
cargo run >%vcv_plugin_dir_win%\src\plugin.cpp
if errorlevel 1 (echo Cargo run failed >&2 && goto fail)

%mingw_dir%\usr\bin\env.exe RACK_DIR=%rack_sdk_dir_mingw% MSYSTEM=MINGW64 /usr/bin/bash -l -c "cd %vcv_plugin_dir_mingw% && make install"
if errorlevel 1 (echo Plugin build failed >&2 && goto fail)



goto end

:fail
cd %here_win%
exit /B 1

:end
cd %here_win%
