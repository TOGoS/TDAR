@echo off

setlocal

set self_name=%~nx0
set any_usage_errors=0
set target=%~1

if "%target%"=="local45" goto target_okay
if "%target%"=="universal45" goto target_okay
if "%target%"=="" (echo %self_name%: Error: No target specified (try 'local45' or 'universal45') >&2 && goto fail)

echo %self_name%: Error: Bad target: '%target%' >&2
goto fail

:target_okay

if not defined PYTHON_EXE      (echo %self_name%: Error: PYTHON_EXE not set >&2      && set any_usage_errors=1)
if not defined JUKEBOX_SDK_DIR (echo %self_name%: Error: JUKEBOX_SDK_DIR not set >&2 && set any_usage_errors=1)
if not defined RE2DRENDER_EXE  (echo %self_name%: Error: RE2DRENDER_EXE not set >&2  && set any_usage_errors=1)

if not defined CCOLLECT_CMD set CCOLLECT_CMD=deno run --allow-read --allow-write ..\..\P0019\src\sgutil\deno\ccollect.ts

if "%any_usage_errors%"=="0" goto no_usage_errors

echo %self_name%: Aborting due to aforementioned problems. >&2
echo %self_name%: You might try using set-up-environment.bat to set some variables. >&2
echo Usage: %self_name%
goto fail

:no_usage_errors

if not defined LIB (echo %self_name%: Warning: LIB not set; you might try using set-up-environment.bat to initialize it >&2)

@echo on

rem Copy in any SynthGen libs
rem TODO: Move shared libs from P0018 to P0019
:%CCOLLECT_CMD% ^
:	P0015C.cpp ^
:	--ignore-missing ^
:	--include+source-dir=..\..\P0018\src\sgtatool-libs\cpp ^
:	--header+source-output-dir=src\sglibs

copy %JUKEBOX_SDK_DIR%\Examples\SimpleInstrument\GUI2D\*.png GUI2D\
:mkdir GUI\Output
:copy %JUKEBOX_SDK_DIR%\Examples\SimpleInstrument\GUI\Output\*.png GUI\Output\
mkdir Resources\Public
copy %JUKEBOX_SDK_DIR%\Examples\SimpleInstrument\Resources\Public\*.wav Resources\Public\
mkdir Resources\Private
copy %JUKEBOX_SDK_DIR%\Examples\SimpleInstrument\Resources\Private\ Resources\Private\

rem Running RE2DRender takes a while.
rem Maybe only run it when contents change
rem Man I need to make a whole build system, don't I.
rem Maybe it's time to port tjbuild to Deno.
%RE2DRENDER_EXE% GUI2D GUI

if "%target%"=="local45" %PYTHON_EXE% ../scripts/build45.py local45 Testing
if "%target%"=="universal45" %PYTHON_EXE% ../scripts/build45.py universal45

goto eof


:fail
exit /b 1

:eof
