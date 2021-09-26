@echo off

setlocal

set self_name=%~nx0
set sgta_exe=build\Debug\sgtatool.exe --trace
set sgta_self_test_exe=build\Debug\sgtatool-self-test.exe

call make.bat
if errorlevel 1 goto build_failed

mkdir temp

%sgta_self_test_exe%
if errorlevel 1 (echo Self-test failed >&2 && goto test_failed)

%sgta_exe% < res\sounds\empty.sgta
if errorlevel 1 (echo Failed to parse res\sounds\empty.sgta >&2 && goto test_failed)

%sgta_exe% < res\sounds\almostempty.sgta
if errorlevel 1 (echo Failed to parse res\sounds\almostempty.sgta >&2 && goto test_failed)

%sgta_exe% < res\sounds\silence.sgta
if errorlevel 1 (echo Failed to parse res\sounds\silence.sgta >&2 && goto test_failed)

%sgta_exe% < res\sounds\echohelloworld.sgta > temp\echohelloworld.actual-result.txt
if errorlevel 1 (echo Failed to parse res\sounds\echohelloworld.sgta >&2 && goto test_failed)
diff res\sounds\echohelloworld.expected-result.txt temp\echohelloworld.actual-result.txt
if errorlevel 1 (echo echohelloworld did not emit the expected output && goto test_failed)

%sgta_exe% < res\sounds\silence+echo-sample-count.sgta > temp\silence+echo-sample-count.actual-result.txt
if errorlevel 1 (echo Failed to parse res\sounds\silence+echo-sample-count.sgta >&2 && goto test_failed)
diff res\sounds\silence+echo-sample-count.expected-result.txt temp\silence+echo-sample-count.actual-result.txt
if errorlevel 1 (echo echohelloworld did not emit the expected output && goto test_failed)


echo %self_name%: All tests passed!
goto  eof

:build_failed
echo %self_name%: Build failed; can't run. >&2
exit /B 1

:test_failed
echo %self_name%: A test failed. >&2
exit /B 1

:eof
