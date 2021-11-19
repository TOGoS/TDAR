@echo off

setlocal

set self_name=%~nx0
set sgta_exe=build\Debug\sgtatool.exe
set sgta_self_test_exe=build\Debug\sgtatool-self-test.exe

call make.bat
if errorlevel 1 goto build_failed

deno run ^
     --allow-env ^
     --allow-read=res --allow-write=temp ^
     --allow-run=%sgta_self_test_exe:\=/%,%sgta_exe:\=/% ^
     scripts\test.ts %*
if errorlevel 1 goto test_failed
echo %self_name%: All tests passed!
goto eof

:build_failed
echo %self_name%: Build failed; can't run. >&2
exit /B 1

:test_failed
echo %self_name%: A test failed. >&2
exit /B 1

:eof
