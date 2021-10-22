rem TODO Clean this crap up lmao

deno run --allow-read ../scripts/find-tools.ts >%Temp%\.p0015-tool-locations.bat
if errorlevel 1 goto fail

call %Temp%\.p0015-tool-locations.bat
if errorlevel 1 goto fail

deno run --allow-env https://raw.githubusercontent.com/TOGoS/TOGoSUtils/master/bin/pathman.ts ^
	"C:\Program Files\Python39" ^
	"%VS_TOOLS_DIR%" ^
	--from-env ^
	--dedup ^
	--emit-bat > %Temp%\.p0015-path.bat
if errorlevel 1 goto fail

call %Temp%\.p0015-path.bat
if errorlevel 1 goto fail

rem https://docs.microsoft.com/en-us/cpp/build/reference/libpath-additional-libpath?view=msvc-160
rem "Use the /LIBPATH option to override the environment library
rem path. The linker will first search in the path specified by this
rem option, and then search in the path specified in the LIB environment variable."
rem
rem So why am I messing with 'LIBPATH'?
rem
rem Anyway, we'll need kernel32.lib, libucrt.lib, and LIBCMT.lib,
rem which I most recently found in these locations, respectively:
rem
rem set LIB=^
rem C:\Program Files (x86)\Windows Kits\10\Lib\10.0.17763.0\um\x64;^
rem C:\Program Files (x86)\Windows Kits\10\Lib\10.0.17763.0\ucrt\x64;^
rem C:\Program Files (x86)\Microsoft Visual Studio\2017\Community\VC\Tools\MSVC\14.16.27023\lib\x64



if not defined LIBPATH set "LIBPATH=C:\Program Files (x86)\Windows Kits\10\Lib\10.0.19041.0\um\x64"

if not defined JUKEBOX_SDK_DIR set "JUKEBOX_SDK_DIR=D:\apps\JukeboxSDK_420_132_Win\SDK"

goto eof

:fail
exit /b 1

:eof
rem .env.bat loaded successfully!
