@echo off

setlocal

set self_name=%~nx0
set any_usage_errors=0

if not defined PYTHON_EXE      (echo %self_name%: Error: PYTHON_EXE not set >&2      && set any_usage_errors=1)
if not defined JUKEBOX_SDK_DIR (echo %self_name%: Error: JUKEBOX_SDK_DIR not set >&2 && set any_usage_errors=1)

if "%any_usage_errors%"=="0" goto no_usage_errors

echo %self_name%: Aborting due to aforementioned problems. >&2
echo %self_name%: You might try using set-up-environment.bat to set some variables. >&2
goto fail

:no_usage_errors

if not defined LIB (echo %self_name%: Warning: LIB not set; you might try using set-up-environment.bat to initialize it >&2)

@echo on

mkdir GUI\Output
copy %JUKEBOX_SDK_DIR%\Examples\SimpleInstrument\GUI\Output\*.png GUI\Output\
mkdir Resources\Public
copy %JUKEBOX_SDK_DIR%\Examples\SimpleInstrument\Resources\Public\*.wav Resources\Public\
mkdir Resources\Private
copy %JUKEBOX_SDK_DIR%\Examples\SimpleInstrument\Resources\Private\ Resources\Private\

%PYTHON_EXE% ../scripts/build45.py local45 Testing

goto eof


:fail
exit /b 1

:eof
