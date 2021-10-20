deno run --allow-env https://raw.githubusercontent.com/TOGoS/TOGoSUtils/master/bin/pathman.ts ^
	"C:\Program Files\Python39" ^
	"C:\Users\dan.stevens\AppData\Local\Microsoft\WindowsApps" ^
	"D:\Program Files (x86)\Microsoft Visual Studio\2019\Community\VC\Tools\MSVC\14.28.29910\bin\Hostx64\x64" ^
	--from-env ^
	--dedup ^
	--emit-bat > %Temp%\.p0015-path.bat
if errorlevel 1 goto fail
call %Temp%\.p0015-path.bat
if errorlevel 1 goto fail
set "LIBPATH=C:\Program Files (x86)\Windows Kits\10\Lib\10.0.19041.0\um\x64"
set "JUKEBOX_SDK_DIR=D:\apps\JukeboxSDK_420_132_Win\SDK"

goto eof

:fail
exit /b 1

:eof
rem .env.bat loaded successfully!
