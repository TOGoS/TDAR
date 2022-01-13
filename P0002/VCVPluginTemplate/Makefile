# If RACK_DIR is not defined when calling the Makefile, default to two directories above
RACK_DIR ?= ../..

# FLAGS will be passed to both the C and C++ compiler
FLAGS += -Ilib-include
CFLAGS +=
CXXFLAGS +=

# Careful about linking to shared libraries, since you can't assume much about the user's environment and library search path.
# Static libraries are fine, but they should be added to this plugin's build system.
LDFLAGS +=

# Add .cpp files to the build
SOURCES += $(wildcard src/*.cpp lib-src/*.cpp)

# A bit of a hack for until I come with a more systematic way
# to bundle depended-on C++ files:
#src/ext-libs.cpp: $(shell find src/sg2100)
#	find src/sg2100 -name '*.cpp' -printf "#include \"../%p\"" >"$@"

# Add files to the ZIP package when running `make dist`
# The compiled plugin and "plugin.json" are automatically added.
DISTRIBUTABLES += res
DISTRIBUTABLES += $(wildcard LICENSE*)

# Res might not exist due to being empty.
# Therefore, always mkdir -p it before running any other Make rules
# which might assume it exists.
.PHONY: pre-build-stuff
pre-build-stuff:
	mkdir -p res

-include pre-build-stuff

# Include the Rack plugin Makefile framework
include $(RACK_DIR)/plugin.mk
