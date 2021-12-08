cmake_minimum_required(VERSION 3.14.0)

# Project name used by CMake
set(PLUGIN_PROJECT_NAME "SGP20S")

if(NOT VST3_SDK_DIR)
    message(FATAL_ERROR "VST3_SDK_DIR is empty!  This should be the path to the directory containing public.sdk.")
endif()

project(${PLUGIN_PROJECT_NAME})
  
set(SMTG_VSTGUI_ROOT "${VST3_SDK_DIR}")
set(vst3sdk_SOURCE_DIR "${VST3_SDK_DIR}")

add_subdirectory(${VST3_SDK_DIR} ${PROJECT_BINARY_DIR}/vst3sdk)
smtg_enable_vst3_sdk()

smtg_add_vst3plugin(${PLUGIN_PROJECT_NAME}
    source/version.h
    source/myplugincids.h
    source/mypluginprocessor.h
    source/mypluginprocessor.cpp
    source/myplugincontroller.h
    source/myplugincontroller.cpp
    source/mypluginentry.cpp
)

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
