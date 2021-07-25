# Build instructions

## Windows 10

### Build environment

- Install [MSYS2](https://www.msys2.org/).
- Install VCV [Rack and Rack SDK](https://vcvrack.com/downloads/)
  and follow their [build instructions](https://vcvrack.com/manual/Building#setting-up-your-development-environment).
- Install `jq` in a MSYS MinGW terminal: `pacman -S mingw-w64-x86_64-jq`.
- Environment variables to set in `~/.bashrc`: `java_exe`, `cargo_exe`, (`rack_sdk_dir` = `rack_dir`).
