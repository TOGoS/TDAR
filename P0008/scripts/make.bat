@echo off

setlocal

rem %0 to %9 is how you get arguments to .bat scripts.
rem tildes and letters following them indicate transformations we want to apply to them.
rem ~ means interpret quotes rather than giving them back to you
rem n = name, x = extension, 0 means 0th command-line argument (the name of the script itself)
rem so %~nx0 means "the filename (not including directory) and extension of this script", i.e. "make.bat"
set self_name=%~nx0

rem Source and build directories are implied by the current directory;
rem so cd into that directory and then run make.bat.
set build_dir=build

if not defined VST3_SDK_DIR goto :vst3_sdk_dir_not_set

echo %self_name%: build_dir=%build_dir%

:check

if exist %build_dir% goto alreadygenerated

goto generate


:generate

echo %self_name%: Generating build dir using CMake...
cmake -S . -G "Visual Studio 16 2019" -D VST3_SDK_DIR=%VST3_SDK_DIR% -D SMTG_CREATE_PLUGIN_LINK=0 -B %build_dir%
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



rem Some different ways for this script to exit abnormally:

:vst3_sdk_dir_not_set
echo %self_name%: VST3_SDK_DIR is not set!  You should set this to the path to your VST3 SDK directory,
echo %self_name%: which you can download from GitHub like so:
echo %self_name%:   git clone --recursive https://github.com/steinbergmedia/vst3sdk.git D:\apps\vst3sdk
echo %self_name%: (and in that case, `set VST3_SDK_DIR=D:\apps\vst3sdk`)
goto fail

:cmakefail
echo %self_name%: Failed to generate the build directory, so deleting it. >&2
goto fail

:fail
echo %self_name%: Build failed; aborting. >&2
exit /b 1

:eof
