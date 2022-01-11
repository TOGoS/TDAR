@echo off

setlocal
if not defined CMAKE_EXE set CMAKE_EXE=cmake
set "build_dir=build"

if not exist "%build_dir%"   "%CMAKE_EXE%" -A Win32 -B "%build_dir%" -S .
if errorlevel 1 goto fail

"%CMAKE_EXE%" --build "%build_dir%" --config Release
if errorlevel 1 goto fail

goto eof

:fail
exit /B 1

:eof
