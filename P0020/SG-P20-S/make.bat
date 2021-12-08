@echo off

rem Welcome to make.bat,
rem the script that attempts to compile your VST3 plugin.
rem Source and build directories are implied by the current directory;
rem so cd into that directory and then run make.bat.


rem "setlocal [options]" makes any variables declared be only in the scope
rem of this script.
rem "enableextensions" option makes the ERRORLEVEL variable to be a thing,
rem so we can refer to %ERRORLEVEL% in addition to being able to say 'if errorlevel N'
setlocal enableextensions

rem %0 to %9 is how you get arguments to .bat scripts.
rem tildes and letters following them indicate transformations we want to apply to them.
rem ~ means interpret quotes rather than giving them back to you
rem n = name, x = extension, 0 means 0th command-line argument (the name of the script itself)
rem so %~nx0 means "the filename (not including directory) and extension of this script", i.e. "make.bat"
set self_name=%~nx0

rem Be careful if changing this variable,
rem as it is potentially used as an argument to 'rmdir /S /Q' (the Windows equivalent of 'rm -rf')
rem It had better be unique, non-empty, ant not be "C:\"!
set build_dir=build

if not defined VST3_SDK_DIR goto :vst3_sdk_dir_not_set
if not defined VST3_CMAKE_COMPILER goto :vst3_cmake_compiler_not_set

echo %self_name%: build_dir=%build_dir%


:check
if exist "%build_dir%" goto alreadygenerated
goto generate


:generate
echo %self_name%: Generating build dir using CMake...
call cmake -S . -G "%VST3_CMAKE_COMPILER%" -D VST3_SDK_DIR="%VST3_SDK_DIR%" -D SMTG_CREATE_PLUGIN_LINK=0 -B "%build_dir%"
rem 'if errorlevel X Y' does Y if errorlevel is greater or equal to X.
rem Therefore we need this 3-liner to detect positive or negative errorlevels:
if errorlevel 1 goto cmake_fail
if errorlevel 0 goto build
goto cmakefail


:cmake_fail
echo %self_name%: CMake configuration failed with code %ERRORLEVEL%
if not exist "%build_dir%" goto fail
echo %self_name%: deleting %build_dir%. >&2
rmdir /S /Q "%build_dir%"
goto fail


:alreadygenerated
echo %self_name%: %build_dir% already exists, so skipping right to building.
echo %self_name%: Delete %build_dir% if you want to start over.
goto build


:build
echo %self_name%: Building using CMake...
call cmake --build "%build_dir%"
if errorlevel 1 goto build_fail
if errorlevel 0 goto build_success
goto build_fail


:build_fail
echo %self_name%: CMake --build failed with code %ERRORLEVEL%. >&2
rem This is the 'usual' (as far as I can tell) place for the VS installer;
rem If it doesn't exist, it probably means you don't have visual studio installed
if not exist "C:\Program Files (x86)\Microsoft Visual Studio\Installer" goto build_fail_nomsvc
goto fail


:build_fail_nomsvc
echo %self_name%: It looks like Microsoft Visual Studio might not be installed.
echo %self_name%: You can install it using chocolatey; as Administrator:
echo %self_name%:   choco install -y visualstudio2019community visualstudio2019-workload-vctools visualstudio2019-workload-nativedesktop
echo %self_name%: (see P0016/dev-environment-setup.org for more info)
goto fail



:build_success
echo %self_name%: Build successful, as far as I can tell.
echo %self_name%: You'll probably want to copy your .vst3 file
echo %self_name%: (somewhere inside %build_dir%\VST3)
echo %self_name%: to the system VST3 directory.
goto eof


:vst3_sdk_dir_not_set
echo %self_name%: VST3_SDK_DIR is not set!  You should set this to the path to your VST3 SDK directory,
echo %self_name%: which you can download from GitHub like so:
echo %self_name%:   git clone --recursive https://github.com/steinbergmedia/vst3sdk.git D:\apps\vst3sdk
echo %self_name%: (and in that case, `set VST3_SDK_DIR=D:\apps\vst3sdk`)
goto fail


:vst3_cmake_compiler_not_set
echo %self_name%: VST3_CMAKE_COMPILER not set.  This should probably be "Visual Studio 16 2019"
goto fail


:fail
echo %self_name%: Build failed; aborting. >&2
exit /b 1


:eof
