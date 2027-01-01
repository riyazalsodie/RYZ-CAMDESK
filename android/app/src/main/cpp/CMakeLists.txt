cmake_minimum_required(VERSION 3.22.1)
project(camdesk_native LANGUAGES CXX)

add_library(
    camdesk_native
    SHARED
    camdesk_native.cpp
)

target_compile_options(
    camdesk_native
    PRIVATE
    -std=c++17
    -O3
    -ffast-math
    -fvisibility=hidden
    -Wall
    -Wextra
    -Wno-unused-parameter
)

find_library(log-lib log)

target_link_libraries(
    camdesk_native
    ${log-lib}
)

