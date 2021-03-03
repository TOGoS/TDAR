#[path="./util.rs"]
mod util;

use util::TRef;

// Maybe by 'generic expressions' should be enums
// https://www.possiblerust.com/guide/enum-or-trait-object

pub struct FloatLiteral {
    pub literal_value: f32,
}
pub struct VariableSet {
    pub variable_name: String,
    pub value_expression: TRef<dyn CPPExpression>,
}
pub struct VariableGet {
    pub variable_name: String,
}

use std::io;

pub trait CPPExpression {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()>;
}
trait CPPStatement {
    fn emit_cpp_stmt(&self, stream: &mut dyn CPPWriter) -> io::Result<()>;
}

struct CPPVariableDeclaration {
    variable_name: String,
    variable_type: TRef<dyn Type>,
}

struct CPPClassParent {
    is_public: bool,
    class_name: String,
}

enum CPPIncludeStyle {
    ANGLED,
    QUOTED,
}

struct CPPIncludeStatement {
    style: CPPIncludeStyle,
    path: String,
}

struct CPPFunctionDef {
    function_name: String,
    parameters: Vec<CPPVariableDeclaration>,
    statements: Vec<TRef<dyn CPPStatement>>,
    return_type: TRef<dyn Type>,
}

struct CPPClassDef {
    class_name: String,
    parents: Vec<CPPClassParent>,
    members: Vec<TRef<dyn CPPStatement>>,
}

trait Type: CPPExpression {}
struct NamedType {
    type_name: String,
}
struct ConstType {
    target_type: TRef<dyn Type>,
}
struct PointerType {
    target_type: TRef<dyn Type>,
}

//// C++ emission

struct BasicCPPWriter<'a> {
    writer: &'a mut dyn io::Write,
    current_indent: i32,
}
trait CPPWriter {
    fn write(&mut self, buf: &[u8]) -> io::Result<()>;
    fn write_expr(&mut self, expr: &dyn CPPExpression) -> io::Result<()>;
    fn delta_indent(&mut self, delta: i32);
    // Emit a newline and indent to the beginning of the next based on the current indent
    fn begin_line(&mut self) -> io::Result<()>;
    fn end_line(&mut self) -> io::Result<()>;
}
impl<'a> CPPWriter for BasicCPPWriter<'a> {
    fn write(&mut self, buf: &[u8]) -> io::Result<()> {
        self.writer.write(buf)?;
        Ok(())
    }
    fn write_expr(&mut self, expr: &dyn CPPExpression) -> io::Result<()> {
        expr.emit_cpp_expr(self)
    }
    fn delta_indent(&mut self, delta: i32) {
        self.current_indent = self.current_indent + delta;
    }
    fn begin_line(&mut self) -> io::Result<()> {
        for _i in 0..self.current_indent {
            self.write(b"\t")?;
        }
        Ok(())
    }
    fn end_line(&mut self) -> io::Result<()> {
        self.write(b"\n")?;
        Ok(())
    }
}

impl CPPExpression for FloatLiteral {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.write(format!("{:.2}", self.literal_value).as_bytes())?;
        Ok(())
    }
}

impl CPPStatement for CPPIncludeStatement {
    fn emit_cpp_stmt(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.begin_line()?;
        stream.write(b"#include ")?;
        match self.style {
            CPPIncludeStyle::ANGLED => {
                stream.write(b"<")?;
                stream.write(self.path.as_bytes())?;
                stream.write(b">")?;
            }
            CPPIncludeStyle::QUOTED => {
                stream.write(b"\"")?;
                stream.write(self.path.as_bytes())?;
                stream.write(b"\"")?;
            }
        }
        stream.end_line()?;
        Ok(())
    }
}

impl CPPExpression for CPPVariableDeclaration {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        self.variable_type.emit_cpp_expr(stream)?;
        stream.write(b" ")?;
        stream.write(self.variable_name.as_bytes())?;
        Ok(())
    }
}
impl CPPStatement for CPPVariableDeclaration {
    fn emit_cpp_stmt(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.begin_line()?;
        self.emit_cpp_expr(stream)?;
        stream.write(b";")?;
        stream.end_line()?;
        Ok(())
    }
}

impl CPPStatement for CPPFunctionDef {
    fn emit_cpp_stmt(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.begin_line()?;
        self.return_type.emit_cpp_expr(stream)?;
        stream.write(b" ")?;
        stream.write(self.function_name.as_bytes())?;
        stream.write(b"(")?;
        let mut first_parameter = true;
        for param in &self.parameters {
            if first_parameter {
                first_parameter = false;
            } else {
                stream.write(b", ")?;
            }
            param.emit_cpp_expr(stream)?;
        }
        stream.write(b") {")?;
        stream.end_line()?;

        stream.delta_indent(1);
        for stmt in &self.statements {
            stmt.emit_cpp_stmt(stream)?;
        }
        stream.delta_indent(-1);
        stream.begin_line()?;
        stream.write(b"}")?;
        stream.end_line()?;
        Ok(())
    }
}

impl CPPStatement for CPPClassDef {
    fn emit_cpp_stmt(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.begin_line()?;
        stream.write(b"class ")?;
        stream.write(self.class_name.as_bytes())?;
        let mut first_parent = true;
        for parent in &self.parents {
            if first_parent {
                stream.write(b" : ")?;
            } else {
                stream.write(b", ")?;
                first_parent = false;
            }
            if parent.is_public {
                stream.write(b"public ")?;
            }
            stream.write(parent.class_name.as_bytes())?;
        }

        stream.write(b" {")?;
        stream.end_line()?;

        stream.delta_indent(1);
        stream.delta_indent(-1);

        stream.begin_line()?;
        stream.write(b"}")?;
        stream.end_line()?;
        Ok(())
    }
}
impl CPPStatement for VariableSet {
    fn emit_cpp_stmt(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.begin_line()?;
        stream.write(self.variable_name.as_bytes())?;
        stream.write(b" = ")?;
        self.value_expression.emit_cpp_expr(stream)?;
        stream.write(b";")?;
        stream.end_line()?;
        Ok(())
    }
}

impl CPPExpression for VariableGet {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.write(self.variable_name.as_bytes())
    }
}
impl Type for NamedType {}
impl CPPExpression for NamedType {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.write(self.type_name.as_bytes())
    }
}
impl Type for PointerType {}
impl CPPExpression for PointerType {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        self.target_type.emit_cpp_expr(stream)?;
        stream.write(b" *")
    }
}
impl Type for ConstType {}
impl CPPExpression for ConstType {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        self.target_type.emit_cpp_expr(stream)?;
        stream.write(b" const")
    }
}

pub fn generate_plugin_cpp() -> io::Result<()> {
    /*
    let _package = Package {
        title: "My first package".to_string(),
        devices: vec![TRef::new(Device {
            title: "My first device".to_string(),
        })],
    };
    */

    let stdout = io::stdout();
    let mut stdout_handle = stdout.lock();
    let mut cpp_writer = BasicCPPWriter {
        writer: &mut stdout_handle,
        current_indent: 0,
    };

    let plugin_include = CPPIncludeStatement {
        style: CPPIncludeStyle::QUOTED,
        path: "plugin.cpp".to_string(),
    };

    let model_class = CPPClassDef {
        class_name: "MyModel".to_string(),
        parents: vec![CPPClassParent {
            is_public: false,
            class_name: "ModuleWidget".to_string(),
        }],
        members: vec![],
    };

    let plugin_pointer_type = TRef::new(PointerType {
        target_type: TRef::new(NamedType {
            type_name: "Plugin".to_string(),
        }),
    });

    let plugin_instance_global = CPPVariableDeclaration {
        variable_name: "pluginInstance".to_string(),
        variable_type: plugin_pointer_type.clone(),
    };

    let plugin_init_function = CPPFunctionDef {
        function_name: "init".to_string(),
        return_type: TRef::new(NamedType {
            type_name: "void".to_string(),
        }),
        parameters: vec![CPPVariableDeclaration {
            variable_name: "p".to_string(),
            variable_type: plugin_pointer_type.clone(),
        }],
        statements: vec![TRef::new(VariableSet {
            variable_name: "pluginInstance".to_string(),
            value_expression: TRef::new(VariableGet {
                variable_name: "p".to_string(),
            }),
        })],
    };

    //let expression = FloatLiteral {
    //    literal_value: 7.5f32,
    //};

    plugin_include.emit_cpp_stmt(&mut cpp_writer)?;
    cpp_writer.end_line()?;
    model_class.emit_cpp_stmt(&mut cpp_writer)?;
    plugin_instance_global.emit_cpp_stmt(&mut cpp_writer)?;
    plugin_init_function.emit_cpp_stmt(&mut cpp_writer)?;

    Ok(())
}
