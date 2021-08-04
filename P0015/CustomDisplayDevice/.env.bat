winpath --prepend ^
	"C:\Program Files\Python39" ^
	"C:\Users\dan.stevens\AppData\Local\Microsoft\WindowsApps" ^
	"D:\Program Files (x86)\Microsoft Visual Studio\2019\Community\VC\Tools\MSVC\14.28.29910\bin\Hostx64\x64" | ^
winpath --format-set > %Temp%\.p0015-path.bat
call %Temp%\.p0015-path.bat
set "LIBPATH=C:\Program Files (x86)\Windows Kits\10\Lib\10.0.19041.0\um\x64"
set "JUKEBOX_SDK_DIR=D:\apps\JukeboxSDK_420_132_Win\SDK"
