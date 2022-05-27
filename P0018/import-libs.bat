rmdir /s/q src\imported

deno run --import-map ..\P0019\import-map.json --allow-read --allow-write=src/imported ..\P0019\packages\ccollect@0.1\ccollect.ts ^
	--output-dir=src/imported/cpp ^
	--ignore-missing --include+source-dir=..\P0019\packages\sgcpplib@0.1\src\sgcpplib\cpp ^
	--do ^
	src\sgtatool\cpp\sg2100\sgtatool.cpp ^
	src\sgtatool-test\cpp\sgtatool-self-test.cpp

rem Leaving these doesn't seem to trip up CMake,
rem but it seems like it should, so delete them anyway, so we know what's going on.
del src\imported\cpp\sg2100\sgtatool.cpp src\imported\cpp\sgtatool-self-test.cpp
