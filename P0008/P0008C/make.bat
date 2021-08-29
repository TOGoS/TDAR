@echo off

setlocal

set self_name=%~nx0
set build_dir=%~dp0build

echo %self_name%: build_dir=%build_dir%


:check

if exist %build_dir% goto alreadygenerated

goto generate


:generate

echo %self_name%: Generating build dir using CMake...
cmake -S . -G "Visual Studio 16 2019" -D VST3_SDK_DIR=D:\apps\vst3sdk -D SMTG_CREATE_PLUGIN_LINK=0 -B %build_dir%
if errorlevel 1 goto cmakefail

goto build


:alreadygenerated

echo %self_name%: %build_dir% already exists, so skipping right to building.
echo %self_name%: Delete %build_dir% if you want to start over.

goto build



:build

echo %self_name%: Building using CMake...
cmake --build %build_dir%
if errorlevel 1 goto fail

:success

echo %self_name%: Build successful, as far as I can tell.
echo %self_name%: You'll probably want to copy your .vst3 file
echo %self_name%: (somewhere inside %build_dir%\VST3)
echo %self_name%: to the system VST3 directory.

goto eof


:cmakefail
echo %self_name%: Failed to generate the build directory, so deleting it. >&2

:fail
echo %self_name%: Build failed; aborting. >&2
exit /b 1

:eof
