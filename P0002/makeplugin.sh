#!/bin/bash

# A script to replace makeplugin.bat because
# - It's a little bit less windows-specific
# - Msys sometimes takes *forever* to start, so better to only start it once
# - Better scripting facilities
#
# Tested with Msys64 as installed following the VCV Rack Plugin Development Totorial,
# https://vcvrack.com/manual/Building#setting-up-your-development-environment

set -euo pipefail

self_name="$(basename "$0")"
self_dir="$(dirname "$0")"

# Locations on my own computer for cheating
default_java_exe=/c/Program\ Files\ \(x86\)/Java/jre1.8.0_181/bin/java.exe
default_cargo_exe=/c/Users/dan.stevens/.cargo/bin/cargo
default_rack_sdk_dir=/c/Apps/Rack-SDK-1.1.6

if [ -z "${cargo_exe+x}" ] ; then
    if which cago >/dev/null 2>/dev/null ; then
	cargo_exe="$(which cargo)"
    elif [ -f "$default_cargo_exe" ] ; then
	cargo_exe="$default_cargo_exe"
    else
	echo "$self_name: error: No cargo_exe specified, and couldn't find it on the path" >&2
	exit 1
    fi
fi

if [ -z "${java_exe+x}" ] ; then
    if which cago >/dev/null 2>/dev/null ; then
	java_exe="$(which java)"
    elif [ -f "$default_java_exe" ] ; then
	java_exe="$default_java_exe"
    else
	echo "$self_name: error: No java_exe specified, and couldn't find it on the path" >&2
	exit 1
    fi
fi

if [ -z "${RACK_DIR+x}" ] ; then
    if [ -d "${default_rack_sdk_dir}" ] ; then
	RACK_DIR="${default_rack_sdk_dir}"
    else
	echo "$self_name: error: No RACK_DIR specified" >&2
	exit 1
    fi
fi

export RACK_DIR

safer_rmrf() {
    path_to_rm="$1"
    if [ -z "$path_to_rm" ] ; then
	echo "Refusing to rm -rf empty path" >&2
	exit 1
    elif [ "$path_to_rm" == '/' ] ; then
	echo "Refusing to rm -rf '/'" >&2
	exit 1
    fi
    echo fake rm -rf "$path_to_rm"
}

p0002_dir="$self_dir"

if [ -z "$p0002_dir" ] ; then
    echo "$self_name: error: \$p0002_dir somehow empty" >&2
    exit 1
fi

sg_out="$p0002_dir/target/sg-out.am"
vcv_plugins_dir="$p0002_dir/target/vcv-plugins"
specific_plugin_slug=
template_plugin_dir="$p0002_dir/VCVPluginTemplate"

mkdir -p "$vcv_plugins_dir"

(cd "$p0002_dir/Generator" && "$cargo_exe" build)

synthgenerate_exe="$p0002_dir/Generator/target/debug/synthgenerate.exe"

"$synthgenerate_exe" "$p0002_dir/Devices/SimpleOsc.xml" > "$sg_out"

# TODO: Read from sg_out
vcv_plugin_slugs=(SG2100P0002SimpleOscPlugin)

for vcv_plugin_slug in "${vcv_plugin_slugs[@]}" ; do
    vcv_plugin_dir="$vcv_plugins_dir/$vcv_plugin_slug"
    safer_rmrf "$vcv_plugin_dir"
    cp -R "$template_plugin_dir" "$vcv_plugin_dir"
done

"$java_exe" -jar "$p0002_dir/ext-lib/AlmostMultipartDecoder.jar" --extract:"$vcv_plugins_dir"="vcv-plugins" <"$sg_out"

for vcv_plugin_slug in "${vcv_plugin_slugs[@]}" ; do
    vcv_plugin_dir="$vcv_plugins_dir/$vcv_plugin_slug"
    make -C "$vcv_plugin_dir" install
done
