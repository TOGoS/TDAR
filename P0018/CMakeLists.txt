cmake_minimum_required(VERSION 3.0)

project(sgtatool)


# Need
# C++17 for string_view
set(CMAKE_CXX_STANDARD 11)

# For now, importing libraries into src/imported using ccollect.
# Otherwise CMake would glob too many things and complain when dependencies
# that we don't need for SGTATool are missing.
#set(SGP0019_PACKAGES_DIR ../P0019/packages)
#set(sgcpplib_src "${SGP0019_PACKAGES_DIR}/sgcpplib@0.1/src/sgcpplib/cpp")
set(sgcpplib_src "src/imported/cpp")
include_directories(${sgcpplib_src})

## Libs

file(GLOB_RECURSE sgtatool_libs_src CONFIGURE_DEPENDS "${sgcpplib_src}/*.cpp" "${sgcpplib_src}/*.hpp")
add_library(sgtatool-libs STATIC ${sgtatool_libs_src})

## SGTATool

file(GLOB_RECURSE sgtatool_src CONFIGURE_DEPENDS "src/sgtatool/sgtatool.cpp")
add_executable(sgtatool ${sgtatool_src})
if(WIN32)
  target_link_libraries(sgtatool wsock32 ws2_32)
endif()
target_link_libraries(sgtatool sgtatool-libs)

## Self test

file(GLOB_RECURSE sgtatool_test_src CONFIGURE_DEPENDS "src/sgtatool-test/cpp/sgtatool-self-test.cpp")
add_executable(sgtatool-self-test ${sgtatool_test_src})
target_link_libraries(sgtatool-self-test sgtatool-libs)
