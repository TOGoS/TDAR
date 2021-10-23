@rem This script will do its best to set up your environment so that
@rem make.bat can do its thing.  You may want to create a .env.bat that
@rem explicitly sets needed variables (sich as JUKEBOX_SDK_DIR) if
@rem things are in places where find-tools.ts cannot find them.

@set self_name=%~nx0
@set self_dir=%~dp0

deno run --allow-read %self_dir%find-tools.ts >%Temp%\.p0015-tool-locations.bat
@if errorlevel 1 goto fail

call %Temp%\.p0015-tool-locations.bat
@if errorlevel 1 goto fail

deno run --allow-env https://raw.githubusercontent.com/TOGoS/TOGoSUtils/master/bin/pathman.ts ^
	"%VS_TOOLS_DIR%" ^
	--from-env ^
	--dedup ^
	--emit-bat > %Temp%\.p0015-path.bat
@if errorlevel 1 goto fail

call %Temp%\.p0015-path.bat
@if errorlevel 1 goto fail

goto eof

:fail
echo %self_name%: Exiting due to errors!
exit /b 1

:eof
rem .env.bat loaded successfully!
