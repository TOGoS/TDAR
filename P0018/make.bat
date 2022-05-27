@echo off

setlocal enableextensions

set build_dir=build

set self_name=%~nx0

if exist "%build_dir%" goto build
goto configure


:configure
md "%build_dir%"
call cmake -G "Visual Studio 16 2019" -S . -B "%build_dir%"
if errorlevel 1 goto failed
if errorlevel 0 goto build
goto failed


:build
rem Calling import-libs for each build is not ideal.
rem Should only do it if source files have changed.
call import-libs.bat
if errorlevel 1 goto failed
call cmake --build "%build_dir%"
if errorlevel 1 goto failed
if errorlevel 0 goto build_succeeded
goto failed


:build_succeeded
echo %self_name%: Hooray, CMake seems to have built the thing successfully!
goto eof


:failed
echo %self_name%: Oh no, build failed. >&2
exit /B 1


:eof
