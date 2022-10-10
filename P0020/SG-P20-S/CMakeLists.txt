cmake_minimum_required(VERSION 3.12.0)

# Project name used by CMake
set(PLUGIN_PROJECT_NAME "SG-P20-S")

if(NOT VST3_SDK_DIR)
    message(FATAL_ERROR "VST3_SDK_DIR is empty!  This should be the path to the directory containing public.sdk.")
endif()

project(${PLUGIN_PROJECT_NAME})

set(SMTG_VSTGUI_ROOT "${VST3_SDK_DIR}")
set(vst3sdk_SOURCE_DIR "${VST3_SDK_DIR}")

add_subdirectory(${VST3_SDK_DIR} ${PROJECT_BINARY_DIR}/vst3sdk)
smtg_enable_vst3_sdk()

set(SGP0019_PACKAGES_DIR ../../P0019/packages)
set(sgcpplib_src_dir "${SGP0019_PACKAGES_DIR}/sgcpplib@0.1/src/sgcpplib/cpp")

file(GLOB_RECURSE plugin_source_files
	"src/plugin/cpp/*.cpp" "src/plugin/cpp/*.hpp" "src/plugin/cpp/*.h"
	"${sgcpplib_src_dir}/sg2100/util/stringutil.cpp"
)

smtg_add_vst3plugin(${PLUGIN_PROJECT_NAME} ${plugin_source_files})
target_include_directories(${PLUGIN_PROJECT_NAME} PRIVATE "${sgcpplib_src_dir}")

#- VSTGUI Wanted ----
if(SMTG_ADD_VSTGUI)
    target_sources(${PLUGIN_PROJECT_NAME}
        PRIVATE
            resource/myplugineditor.uidesc
    )
    target_link_libraries(${PLUGIN_PROJECT_NAME}
        PRIVATE
            vstgui_support
    )
    smtg_add_vst3_resource(${PLUGIN_PROJECT_NAME} "resource/myplugineditor.uidesc")
    # smtg_add_vst3_resource(${PLUGIN_PROJECT_NAME} "resource/panel.png")
    # smtg_add_vst3_resource(${PLUGIN_PROJECT_NAME} "resource/knob72.png")

    file(GLOB_RECURSE ui_image_files "resource/*.png")
    foreach(ui_image_file ${ui_image_files})
        smtg_add_vst3_resource(${PLUGIN_PROJECT_NAME} ${ui_image_file})
    endforeach()
endif()
# -------------------

#I don't need these stinkin' pngs cluttering up my Git repo!
# smtg_add_vst3_snapshot(${PLUGIN_PROJECT_NAME} resource/581310EDA0145A8BAE43E5CCEE020C34_snapshot.png)
# smtg_add_vst3_snapshot(${PLUGIN_PROJECT_NAME} resource/581310EDA0145A8BAE43E5CCEE020C34_snapshot_2.0x.png)

target_link_libraries(${PLUGIN_PROJECT_NAME}
    PRIVATE
        sdk
)

if(SMTG_MAC)
    set(CMAKE_OSX_DEPLOYMENT_TARGET 10.12)
    smtg_set_bundle(${PLUGIN_PROJECT_NAME}
		BUNDLE_IDENTIFIER net.nuke24.sg2100.p0008.b
		INFOPLIST "${CMAKE_CURRENT_LIST_DIR}/resource/Info.plist" PREPROCESS
    )
    smtg_set_debug_executable(${PLUGIN_PROJECT_NAME}
        "/Applications/VST3PluginTestHost.app"
        "--pluginfolder;$(BUILT_PRODUCTS_DIR)"
    )
elseif(SMTG_WIN)
    target_sources(${PLUGIN_PROJECT_NAME} PRIVATE 
        resource/win32resource.rc
    )
    if(MSVC)
        set_property(DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR} PROPERTY VS_STARTUP_PROJECT ${PLUGIN_PROJECT_NAME})
    
        smtg_set_debug_executable(${PLUGIN_PROJECT_NAME}
            "$(ProgramW6432)/Steinberg/VST3PluginTestHost/VST3PluginTestHost.exe"
            "--pluginfolder \"$(OutDir)/\""
        )
    endif()
endif()
