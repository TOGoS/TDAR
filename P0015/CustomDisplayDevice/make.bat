mkdir GUI\Output

if "%JUKEBOX_SDK_DIR%" == "" (echo Error: JUKEBOX_SDK_DIR must be set >&2 && goto fail)

copy %JUKEBOX_SDK_DIR%\Examples\CustomDisplayDevice\GUI\Output\*.png GUI\Output\

python build45.py local45 Testing 

goto eof


:fail
exit /b 1

:eof
