use synthgen2100_p0002_generator::codegen::{vcv, cpp, cpp::CppWriter};
use std::io;

fn main() -> io::Result<()> {
    let stdout = io::stdout();
    let mut stdout_handle = stdout.lock();
    let mut cpp_writer = cpp::BasicCppWriter::new(&mut stdout_handle);

    let plugin = vcv::demoplugin::make_test_plugin();
    let plugin_cpp = vcv::generate_plugin_cpp(&plugin)?;
    cpp_writer.write_stmt(&*plugin_cpp)
}
