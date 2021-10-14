cmake_minimum_required(VERSION 3.0)

project(sgtatool)


# Need
# C++17 for string_view
# C++20 for std::string_view.starts_with
set(CMAKE_CXX_STANDARD 20)

include_directories("src/sgtatool-libs/cpp")

## Libs

file(GLOB_RECURSE sgtatool_libs_src CONFIGURE_DEPENDS "src/sgtatool-libs/*.cpp" "src/sgtatool-libs/*.hpp")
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
