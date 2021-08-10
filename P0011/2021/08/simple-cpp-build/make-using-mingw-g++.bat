rem Build using G++, which for me is in C:/tools/msys64/mingw64/bin/g++,
rem i.e. MSYS64 installed with `choco install mingw`
rem and then `pacman -Su git wget make tar unzip zip mingw-w64-x86_64-gcc mingw-w64-x86_64-gdb mingw-w64-x86_64-cmake autoconf automake mingw-w64-x86_64-libtool mingw-w64-x86_64-jq python`
rem (not all that stuff is necessarily needed, but that command was copied from VCV Rack installation)

g++ -Wall -Wextra -Werror -o hello-world.exe hello-world.cpp
