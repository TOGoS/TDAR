cmake_minimum_required(VERSION 3.0)

project(sgtatool)


# Need
# C++17 for string_view
# C++20 for std::string_view.starts_with
set(CMAKE_CXX_STANDARD 20)

add_executable(sgtatool src/sgtatool/cpp/sg2100/sgtatool.cpp)
