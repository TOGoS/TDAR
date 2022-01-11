@echo off

setlocal

set self_name=%~nx0
set any_usage_errors=

:if not defined PYTHON_EXE      (echo %self_name%: Error: PYTHON_EXE not set >&2      && set any_usage_errors=1)
:if not defined JUKEBOX_SDK_DIR (echo %self_name%: Error: JUKEBOX_SDK_DIR not set >&2 && set any_usage_errors=1)
:if not defined RE2DRENDER_EXE  (echo %self_name%: Error: RE2DRENDER_EXE not set >&2  && set any_usage_errors=1)

if not defined CCOLLECT_CMD set CCOLLECT_CMD=deno run --allow-read --allow-write ..\..\P0019\src\sgutil\deno\ccollect.ts

if defined any_usage_errors goto fail

deno run --import-map=../../P0019/import-map.json --allow-all make.ts %*
goto eof



:the_old_version

@echo off

setlocal

set self_name=%~nx0
set any_usage_errors=0
set target=%~1
set checkdeps_cmd=deno run --allow-read %~dp0..\..\P0015\scripts\checkdeps.ts

set build_local45=
set build_universal45=

if "%target%"=="local45" (set build_local45=1 & goto target_okay)
if "%target%"=="universal45" (set build_universal45 & goto target_okay)
if "%target%"=="all" (set build_local45=1 & set build_universal45=1 & goto target_okay)
if "%target%"=="" (set build_local45=1 & set build_universal45=1 & goto target_okay)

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

if not exist GUI2D (echo %self_name%: Error: GUI2D does not exist>&2 & goto fail)

rem Copy in any SynthGen libs
rem TODO: Move shared libs from P0018 to P0019
:%CCOLLECT_CMD% ^
:	P0015C.cpp ^
:	--ignore-missing ^
:	--include+source-dir=..\..\P0018\src\sgtatool-libs\cpp ^
:	--header+source-output-dir=src\sglibs


%checkdeps_cmd% GUI2D %JUKEBOX_SDK_DIR%\Examples\SimpleInstrument\GUI2D
if errorlevel 10 (echo GUI2D seems up-to-date; skipping copy&goto gui2d_updated)
if errorlevel 1 goto fail
copy %JUKEBOX_SDK_DIR%\Examples\SimpleInstrument\GUI2D\*.png GUI2D\
call :touchdir GUI2D
:gui2d_updated

%checkdeps_cmd% Resources\Public %JUKEBOX_SDK_DIR%\Examples\SimpleInstrument\Resources\Public\
if errorlevel 10 (echo Resources\Public seems up-to-date; skipping copy&goto public_updated)
if errorlevel 1 goto fail
mkdir Resources\Public
copy %JUKEBOX_SDK_DIR%\Examples\SimpleInstrument\Resources\Public\*.wav Resources\Public\
call :touchdir Resources\Public
:public_updated

%checkdeps_cmd% Resources\Private %JUKEBOX_SDK_DIR%\Examples\SimpleInstrument\Resources\Private
if errorlevel 10 (echo Resources\Private seems up-to-date; skipping copy&goto private_updated)
if errorlevel 1 goto fail
mkdir Resources\Private
copy %JUKEBOX_SDK_DIR%\Examples\SimpleInstrument\Resources\Private\ Resources\Private\
call :touchdir Resources\Private
:private_updated

rem Running RE2DRender takes a while.
rem Maybe only run it when contents change
rem Man I need to make a whole build system, don't I.
rem Maybe it's time to port tjbuild to Deno.
%checkdeps_cmd% GUI\Output GUI2D
if errorlevel 10 (echo GUI\Output seems up-to-date; skipping RE2DRender&goto gui_updated)
mkdir GUI\Output
%RE2DRENDER_EXE% GUI2D GUI
rem Hopefully RE2DRender actually worked??
call :touchdir Resources\Private
:gui_updated

if defined build_local45 %PYTHON_EXE% ../../P0015/scripts/build45.py local45 Testing
if errorlevel 1 goto fail
if defined build_universal45 %PYTHON_EXE% ../../P0015/scripts/build45.py universal45
if errorlevel 1 goto fail

goto eof


:touchdir
mkdir "%~1"
echo >"%~1\.dummy.txt"
del "%~1\.dummy.txt"
exit /b 0


:fail
echo %self_name%: Failed; exiting with status 1 >&2
exit /b 1

:eof
