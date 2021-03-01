use std::io;

fn main() -> io::Result<()> {
    synthgen2100::cpp::generate_plugin_cpp()
}
