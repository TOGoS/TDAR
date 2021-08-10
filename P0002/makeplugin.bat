@echo off

setlocal

echo Note: You may want to open MinGW and se makeplugin.sh, instead.

set p0002_dir=%~dp0

set any_errors=0
if not defined mingw_dir (echo Please set mingw_dir >&2 && set any_errors=1)
if not defined rack_sdk_dir (echo Please set rack_sdk_dir >&2 && set any_errors=1)
if "%any_errors%"=="1" goto fail

set p0002_dir_mingw=%p0002_dir:\=/%
set rack_sdk_dir_mingw=%rack_sdk_dir:\=/%

echo P0002 (win):   %p0002_dir%
echo P0002 (mingw): %p0002_dir_mingw%

set vcv_plugin_template_dir=%p0002_dir%\VCVPluginTemplate
set vcv_plugin_template_dir_mingw=%vcv_plugin_template_dir:\=/%

set vcv_plugin_dir=%p0002_dir%\target\vcv-plugin
set vcv_plugin_dir_mingw=%vcv_plugin_dir:\=/%

mkdir %p0002_dir%\target

set dobash=%mingw_dir%\usr\bin\env.exe RACK_DIR=%rack_sdk_dir_mingw% MSYSTEM=MINGW64 /usr/bin/bash -l -c



%dobash% "rm -rf %vcv_plugin_dir_mingw%"
%dobash% "cp -r %vcv_plugin_template_dir_mingw% %vcv_plugin_dir_mingw%"

cd generator
cargo run --bin synthgenerate %p0002_dir%\Devices\SimpleOsc.xml >%p0002_dir%\target\SimpleOsc.am
if errorlevel 1 (echo Cargo run failed >&2 && goto fail)

java -jar %p0002_dir%\ext-lib\AlmostMultipartDecoder.jar --extract:%vcv_plugin_dir%=vcv-plugins/SG2100P0002SimpleOscPlugin <%p0002_dir%\target\SimpleOsc.am
if errorlevel 1 (echo Almost-multipart extraction failed >&2 && goto fail)

%dobash% "cd %vcv_plugin_dir_mingw% && make install"
if errorlevel 1 (echo Plugin build failed >&2 && goto fail)



goto end

:fail
cd %p0002_dir%
exit /B 1

:end
cd %p0002_dir%
