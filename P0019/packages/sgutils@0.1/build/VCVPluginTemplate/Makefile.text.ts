const text =
	"# If RACK_DIR is not defined when calling the Makefile, default to two directories above\n" +
	"RACK_DIR ?= ../..\n" +
	"\n" +
	"# FLAGS will be passed to both the C and C++ compiler\n" +
	"FLAGS += -Ilib-include\n" +
	"CFLAGS +=\n" +
	"CXXFLAGS +=\n" +
	"\n" +
	"# Careful about linking to shared libraries, since you can't assume much about the user's environment and library search path.\n" +
	"# Static libraries are fine, but they should be added to this plugin's build system.\n" +
	"LDFLAGS +=\n" +
	"\n" +
	"# Add .cpp files to the build\n" +
	"SOURCES += $(wildcard src/*.cpp lib-src/*.cpp)\n" +
	"\n" +
	"# A bit of a hack for until I come with a more systematic way\n" +
	"# to bundle depended-on C++ files:\n" +
	"#src/ext-libs.cpp: $(shell find src/sg2100)\n" +
	"#\tfind src/sg2100 -name '*.cpp' -printf \"#include \\\"../%p\\\"\" >\"$@\"\n" +
	"\n" +
	"# Add files to the ZIP package when running `make dist`\n" +
	"# The compiled plugin and \"plugin.json\" are automatically added.\n" +
	"DISTRIBUTABLES += res\n" +
	"DISTRIBUTABLES += $(wildcard LICENSE*)\n" +
	"\n" +
	"# Res might not exist due to being empty.\n" +
	"# Therefore, always mkdir -p it before running any other Make rules\n" +
	"# which might assume it exists.\n" +
	".PHONY: pre-build-stuff\n" +
	"pre-build-stuff:\n" +
	"\tmkdir -p res\n" +
	"\n" +
	"-include pre-build-stuff\n" +
	"\n" +
	"# Include the Rack plugin Makefile framework\n" +
	"include $(RACK_DIR)/plugin.mk\n";
export default text;
