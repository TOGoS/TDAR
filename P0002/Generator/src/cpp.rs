//use crate::device::{Component, Device, SignalRole};
use crate::model::device::{DeviceComponent, DevicePrototype};
use crate::model::expression::{ComponentValueChannel, Expression};
use crate::model::widget::{Widget, WidgetPosition};
use crate::util::TRef;
use std::collections::{HashMap, HashSet};
use std::io::{Error, ErrorKind};

// Maybe (local-set-key (kbd "C-c C-c") 'tog-cargo-build)

// Maybe by 'generic expressions' should be enums
// https://www.possiblerust.com/guide/enum-or-trait-object

pub struct FloatLiteral {
    pub literal_value: f64,
}
pub struct IntLiteral {
    pub literal_value: i64,
}
pub struct VariableSet {
    pub variable_name: String,
    pub value_expression: TRef<dyn CPPExpression>,
}
pub struct VariableGet {
    pub variable_name: String,
}
pub struct CPPSourceExpression {
    pub source_text: String,
}
pub struct CPPFunctionCall {
    pub function_expression: TRef<dyn CPPExpression>,
    pub template_argument_expressions: Vec<TRef<dyn CPPExpression>>,
    pub argument_expressions: Vec<TRef<dyn CPPExpression>>,
}
pub struct CPPSubscriptExpression {
    pub object_expression: TRef<dyn CPPExpression>,
    pub key_expression: TRef<dyn CPPExpression>,
}
pub struct CPPMethodCall {
    pub object_expression: TRef<dyn CPPExpression>,
    pub method_name: String,
    pub template_argument_expressions: Vec<TRef<dyn CPPExpression>>,
    pub argument_expressions: Vec<TRef<dyn CPPExpression>>,
}
pub struct CPPInfixExpression {
    pub symbol: String,
    pub argument_expressions: Vec<TRef<dyn CPPExpression>>,
}
pub struct CPPIfElseExpression {
    pub condition_expression: TRef<dyn CPPExpression>,
    pub when_true_expression: TRef<dyn CPPExpression>,
    pub when_false_expression: TRef<dyn CPPExpression>,
}
impl Default for CPPFunctionCall {
    fn default() -> Self {
        Self {
            function_expression: TRef::new(CPPSourceExpression {
                source_text: "please compile error".to_string(),
            }),
            template_argument_expressions: vec![],
            argument_expressions: vec![],
        }
    }
}
pub struct CPPForLoop {
    // Maybe those should be CPPInlineStatements or something idk
    pub init_statement: TRef<dyn CPPExpression>,
    pub test_expression: TRef<dyn CPPExpression>,
    pub update_statement: TRef<dyn CPPExpression>,
    pub body: TRef<dyn CPPStatement>,
}

use std::io;

use std::io::{Cursor, Read, Seek, SeekFrom};

pub trait CPPExpression: Send + Sync {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()>;
    fn to_string(&self) -> String {
        let mut c = Cursor::new(Vec::new());
        let mut writer = BasicCPPWriter {
            writer: &mut c,
            current_indent: 0,
        };
        self.emit_cpp_expr(&mut writer).unwrap();
        c.seek(SeekFrom::Start(0)).unwrap();
        let mut out = Vec::new();
        c.read_to_end(&mut out).unwrap().to_string()
    }
}
pub trait CPPStatement: Send + Sync {
    fn emit_cpp_stmt(&self, stream: &mut dyn CPPWriter) -> io::Result<()>;
}

struct CPPStatementGroup {
    statements: Vec<TRef<dyn CPPStatement>>,
    spacing: u32,
}

struct CPPVariableDeclaration {
    variable_name: String,
    variable_type: TRef<dyn Type>,
}
struct CPPVariableDeclarationWithSet {
    variable_name: String,
    variable_type: TRef<dyn Type>,
    value_expression: TRef<dyn CPPExpression>,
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

struct CPPMemberInitializer {
    pub member_name: String,
    pub argument_expressions: Vec<TRef<dyn CPPExpression>>,
}

struct CPPFunctionDefinition {
    function_name: String,
    parameters: Vec<CPPVariableDeclaration>,
    statements: Vec<TRef<dyn CPPStatement>>,
    return_type: TRef<dyn Type>,
    is_override: bool,
}
impl Default for CPPFunctionDefinition {
    fn default() -> Self {
        Self {
            function_name: "please provide a function name".to_string(),
            parameters: vec![],
            statements: vec![],
            return_type: named_type("void"),
            is_override: false,
        }
    }
}

struct CPPConstructorDefinition {
    class_name: String,
    parameters: Vec<CPPVariableDeclaration>,
    statements: Vec<TRef<dyn CPPStatement>>,
    initializers: Vec<CPPMemberInitializer>,
}
enum CPPMemberVisibility {
    Public,
    Private,
    Protected,
}
impl CPPStatement for CPPMemberVisibility {
    fn emit_cpp_stmt(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.delta_indent(-1);
        stream.begin_line()?;
        stream.write(match self {
            CPPMemberVisibility::Public => b"public:",
            CPPMemberVisibility::Protected => b"protected:",
            CPPMemberVisibility::Private => b"public:",
        })?;
        stream.end_line()?;
        stream.delta_indent(1);
        Ok(())
    }
}

struct CPPClassDefinition {
    metaclass_name: String,
    class_name: String,
    parents: Vec<CPPClassParent>,
    members: Vec<TRef<dyn CPPStatement>>,
}

struct CPPEnumDefinition {
    enum_name: String,
    value_names: Vec<String>,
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
struct ReferenceType {
    target_type: TRef<dyn Type>,
}
struct CPPTemplatedType {
    target_type: TRef<dyn Type>,
    template_argument_expressions: Vec<TRef<dyn CPPExpression>>,
}

struct CPPStructInitializer {
    value_expressions: Vec<TRef<dyn CPPExpression>>,
}

struct CPPTypeExpression {
    the_type: TRef<dyn Type>,
}

//// C++ emission

fn write_statements(
    statements: &Vec<TRef<dyn CPPStatement>>,
    spacing: u32,
    stream: &mut dyn CPPWriter,
) -> io::Result<()> {
    let mut first = true;
    for stmt in statements {
        if first {
            first = false;
        } else {
            for _i in 0..spacing {
                stream.begin_line()?;
                stream.end_line()?;
            }
        }
        stream.write_stmt(&**stmt)?;
    }
    Ok(())
}

fn write_expr_as_stmt(expr: &dyn CPPExpression, stream: &mut dyn CPPWriter) -> io::Result<()> {
    stream.begin_line()?;
    stream.write_expr(expr)?;
    stream.write(b";")?;
    stream.end_line()?;
    Ok(())
}

impl CPPStatement for CPPStatementGroup {
    fn emit_cpp_stmt(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        write_statements(&self.statements, self.spacing, stream)
    }
}

struct BasicCPPWriter<'a> {
    writer: &'a mut dyn io::Write,
    current_indent: i32,
}
pub trait CPPWriter {
    fn write(&mut self, buf: &[u8]) -> io::Result<()>;
    fn write_expr(&mut self, expr: &dyn CPPExpression) -> io::Result<()>;
    fn write_stmt(&mut self, expr: &dyn CPPStatement) -> io::Result<()>;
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
    fn write_stmt(&mut self, stmt: &dyn CPPStatement) -> io::Result<()> {
        stmt.emit_cpp_stmt(self)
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

fn format_float(v: f64) -> String {
    format!("{:.?}", v)
}

impl CPPExpression for FloatLiteral {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.write(format_float(self.literal_value).as_bytes())
    }
}

impl CPPExpression for IntLiteral {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.write(format!("{}", self.literal_value).as_bytes())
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
        write_expr_as_stmt(self, stream)
    }
}
impl CPPExpression for CPPVariableDeclarationWithSet {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        self.variable_type.emit_cpp_expr(stream)?;
        stream.write(b" ")?;
        stream.write(self.variable_name.as_bytes())?;
        stream.write(b" = ")?;
        self.value_expression.emit_cpp_expr(stream)?;
        Ok(())
    }
}
impl CPPStatement for CPPVariableDeclarationWithSet {
    fn emit_cpp_stmt(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        write_expr_as_stmt(self, stream)
    }
}

fn emit_function_params(
    params: &Vec<CPPVariableDeclaration>,
    stream: &mut dyn CPPWriter,
) -> io::Result<()> {
    stream.write(b"(")?;
    let mut first_parameter = true;
    for param in params {
        if first_parameter {
            first_parameter = false;
        } else {
            stream.write(b", ")?;
        }
        param.emit_cpp_expr(stream)?;
    }
    stream.write(b")")?;
    Ok(())
}

fn emit_function_body(
    statements: &Vec<TRef<dyn CPPStatement>>,
    stream: &mut dyn CPPWriter,
) -> io::Result<()> {
    stream.write(b"{")?;
    stream.end_line()?;
    stream.delta_indent(1);
    for stmt in statements {
        stmt.emit_cpp_stmt(stream)?;
    }
    stream.delta_indent(-1);
    stream.begin_line()?;
    stream.write(b"}")?;
    stream.end_line()?;
    Ok(())
}

impl CPPStatement for CPPFunctionDefinition {
    fn emit_cpp_stmt(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.begin_line()?;
        self.return_type.emit_cpp_expr(stream)?;
        stream.write(b" ")?;
        stream.write(self.function_name.as_bytes())?;
        emit_function_params(&self.parameters, stream)?;
        if self.is_override {
            stream.write(b" override")?;
        }
        stream.write(b" ")?;
        emit_function_body(&self.statements, stream)?;
        Ok(())
    }
}

impl CPPStatement for CPPConstructorDefinition {
    fn emit_cpp_stmt(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.begin_line()?;
        stream.write(self.class_name.as_bytes())?;
        emit_function_params(&self.parameters, stream)?;
        if self.initializers.len() > 0 {
            return compile_error("Oops, initializers not yet implemented");
        }
        stream.write(b" ")?;
        emit_function_body(&self.statements, stream)?;
        Ok(())
    }
}

impl CPPStatement for CPPClassDefinition {
    fn emit_cpp_stmt(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.begin_line()?;
        stream.write(self.metaclass_name.as_bytes())?;
        stream.write(b" ")?;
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
        write_statements(&self.members, 1, stream)?;
        stream.delta_indent(-1);

        stream.begin_line()?;
        stream.write(b"};")?;
        stream.end_line()?;
        Ok(())
    }
}

impl CPPStatement for CPPEnumDefinition {
    fn emit_cpp_stmt(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.begin_line()?;
        stream.write(b"enum ")?;
        stream.write(self.enum_name.as_bytes())?;
        stream.write(b" {")?;

        let mut first_value = true;
        stream.delta_indent(1);
        for value_name in &self.value_names {
            if first_value {
                first_value = false;
            } else {
                stream.write(b",")?;
            }
            stream.end_line()?;
            stream.begin_line()?;
            stream.write(value_name.as_bytes())?;
        }
        stream.delta_indent(-1);
        if !first_value {
            stream.end_line()?;
            stream.begin_line()?;
        }
        stream.write(b"};")?;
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

impl CPPStatement for CPPForLoop {
    fn emit_cpp_stmt(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.begin_line()?;
        stream.write(b"for (")?;
        stream.write_expr(&*self.init_statement)?;
        stream.write(b"; ")?;
        stream.write_expr(&*self.test_expression)?;
        stream.write(b"; ")?;
        stream.write_expr(&*self.update_statement)?;
        stream.write(b") {")?;
        stream.end_line()?;
        stream.delta_indent(1);
        stream.write_stmt(&*self.body)?;
        stream.delta_indent(-1);
        stream.begin_line()?;
        stream.write(b"}")?;
        stream.end_line()?;
        Ok(())
    }
}

//// Types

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
impl Type for ReferenceType {}
impl CPPExpression for ReferenceType {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        self.target_type.emit_cpp_expr(stream)?;
        stream.write(b" &")
    }
}
impl Type for ConstType {}
impl CPPExpression for ConstType {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        self.target_type.emit_cpp_expr(stream)?;
        stream.write(b" const")
    }
}

impl Type for CPPTemplatedType {}
impl CPPExpression for CPPTemplatedType {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        self.target_type.emit_cpp_expr(stream)?;
        stream.write(b"<")?;
        let mut first = true;
        for arg in &self.template_argument_expressions {
            if first {
                first = false;
            } else {
                stream.write(b", ")?;
            }
            stream.write_expr(&**arg)?;
        }
        stream.write(b">")?;
        Ok(())
    }
}

impl CPPExpression for CPPTypeExpression {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        self.the_type.emit_cpp_expr(stream)
    }
}

fn compile_error<T>(message: &str) -> io::Result<T> {
    Err(Error::new(ErrorKind::Other, message))
}

fn compile_error2<T>(prefix: &str, param1: &str) -> io::Result<T> {
    Err(Error::new(
        ErrorKind::Other,
        format!("{}: {}", prefix, param1),
    ))
}

impl CPPExpression for CPPStructInitializer {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.write(b"{")?;
        let mut first_value = true;
        stream.delta_indent(1);
        for value in &self.value_expressions {
            if first_value {
                first_value = false;
            } else {
                stream.write(b",")?;
            }
            stream.end_line()?;
            stream.begin_line()?;
            stream.write_expr(&**value)?;
        }
        stream.delta_indent(-1);
        if !first_value {
            stream.end_line()?;
            stream.begin_line()?;
        }
        stream.write(b"}")?;
        Ok(())
    }
}

impl CPPExpression for CPPSourceExpression {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.write(self.source_text.as_bytes())?;
        Ok(())
    }
}
impl CPPStatement for CPPSourceExpression {
    fn emit_cpp_stmt(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.begin_line()?;
        stream.write(self.source_text.as_bytes())?;
        stream.end_line()?;
        Ok(())
    }
}

fn write_template_arguments(
    args: &Vec<TRef<dyn CPPExpression>>,
    stream: &mut dyn CPPWriter,
) -> io::Result<()> {
    if args.len() > 0 {
        stream.write(b"<")?;
        let mut first_ta = true;
        for ta in args {
            if first_ta {
                first_ta = false;
            } else {
                stream.write(b", ")?;
            }
            stream.write_expr(&**ta)?;
        }
        stream.write(b">")?;
    }
    Ok(())
}
fn write_function_arguments(
    args: &Vec<TRef<dyn CPPExpression>>,
    stream: &mut dyn CPPWriter,
) -> io::Result<()> {
    stream.write(b"(")?;
    let mut is_first_arg = true;
    for arg in args {
        if is_first_arg {
            is_first_arg = false;
        } else {
            stream.write(b", ")?;
        }
        stream.write_expr(&**arg)?;
    }
    stream.write(b")")?;
    Ok(())
}

impl CPPExpression for CPPFunctionCall {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.write_expr(&(*self.function_expression))?;
        write_template_arguments(&self.template_argument_expressions, stream)?;
        write_function_arguments(&self.argument_expressions, stream)?;
        Ok(())
    }
}
impl CPPStatement for CPPFunctionCall {
    fn emit_cpp_stmt(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        write_expr_as_stmt(self, stream)
    }
}

impl CPPExpression for CPPSubscriptExpression {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.write_expr(&(*self.object_expression))?;
        stream.write(b"[")?;
        stream.write_expr(&(*self.key_expression))?;
        stream.write(b"]")?;
        Ok(())
    }
}

impl CPPExpression for CPPMethodCall {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.write_expr(&*self.object_expression)?;
        stream.write(b".")?;
        stream.write(self.method_name.as_bytes())?;
        write_template_arguments(&self.template_argument_expressions, stream)?;
        write_function_arguments(&self.argument_expressions, stream)?;
        Ok(())
    }
}
impl CPPStatement for CPPMethodCall {
    // TODO: Can we have this be the default implementation of CPPStatement for
    // any given CPP expression?

    fn emit_cpp_stmt(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        write_expr_as_stmt(self, stream)
    }
}

impl CPPInfixExpression {
    fn emit_cpp_expr2(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        let mut first = true;
        for arg in &self.argument_expressions {
            if first {
                first = false;
            } else {
                stream.write(b" ")?;
                stream.write(self.symbol.as_bytes())?;
                stream.write(b" ")?;
            }
            stream.write_expr(&**arg)?;
        }
        Ok(())
    }
}
impl CPPExpression for CPPInfixExpression {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.write(b"(")?;
        self.emit_cpp_expr2(stream)?;
        stream.write(b")")?;
        Ok(())
    }
}
impl CPPStatement for CPPInfixExpression {
    fn emit_cpp_stmt(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.begin_line()?;
        self.emit_cpp_expr2(stream)?;
        stream.write(b";")?;
        stream.end_line()?;
        Ok(())
    }
}

impl CPPExpression for CPPIfElseExpression {
    fn emit_cpp_expr(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.write(b"(")?;
        self.condition_expression.emit_cpp_expr(stream)?;
        stream.write(b" ? ")?;
        self.when_true_expression.emit_cpp_expr(stream)?;
        stream.write(b" : ")?;
        self.when_false_expression.emit_cpp_expr(stream)?;
        stream.write(b")")?;
        Ok(())
    }
}

//// Helper functions

fn cpp_float(value: f64) -> TRef<dyn CPPExpression> {
    TRef::new(FloatLiteral {
        literal_value: value,
    })
}
fn cpp_int(value: i64) -> TRef<dyn CPPExpression> {
    TRef::new(IntLiteral {
        literal_value: value,
    })
}
fn cpp_src(source_text: &str) -> TRef<dyn CPPExpression> {
    TRef::new(CPPSourceExpression {
        source_text: source_text.to_string(),
    })
}
fn cpp_src_stmt(source_text: &str) -> TRef<dyn CPPStatement> {
    TRef::new(CPPSourceExpression {
        source_text: source_text.to_string(),
    })
}
fn cpp_comment(text: &str) -> TRef<dyn CPPStatement> {
    TRef::new(CPPSourceExpression {
        source_text: format!("// {}", text),
    })
}
fn cpp_quoted_include(path: &str) -> TRef<dyn CPPStatement> {
    TRef::new(CPPIncludeStatement {
        style: CPPIncludeStyle::QUOTED,
        path: path.to_string(),
    })
}
fn cpp_ident(identifier: &str) -> TRef<dyn CPPExpression> {
    // Same as cpp_src for now...
    TRef::new(CPPSourceExpression {
        source_text: identifier.to_string(),
    })
}
fn cpp_infix(
    a: TRef<dyn CPPExpression>,
    sym: &str,
    b: TRef<dyn CPPExpression>,
) -> TRef<dyn CPPExpression> {
    TRef::new(CPPInfixExpression {
        symbol: sym.to_string(),
        argument_expressions: vec![a, b],
    })
}
fn cpp_subscript(
    obj: TRef<dyn CPPExpression>,
    key: TRef<dyn CPPExpression>,
) -> TRef<dyn CPPExpression> {
    TRef::new(CPPSubscriptExpression {
        object_expression: obj,
        key_expression: key,
    })
}
fn cpp_template_funcall(
    funcname: &str,
    template_args: Vec<TRef<dyn CPPExpression>>,
    args: Vec<TRef<dyn CPPExpression>>,
) -> TRef<dyn CPPExpression> {
    TRef::new(CPPFunctionCall {
        function_expression: cpp_ident(funcname),
        template_argument_expressions: template_args,
        argument_expressions: args,
    })
}
fn cpp_funcall(funcname: &str, args: Vec<TRef<dyn CPPExpression>>) -> TRef<dyn CPPExpression> {
    TRef::new(CPPFunctionCall {
        function_expression: cpp_ident(funcname),
        template_argument_expressions: vec![],
        argument_expressions: args,
    })
}
fn cpp_funcall_stmt(funcname: &str, args: Vec<TRef<dyn CPPExpression>>) -> TRef<dyn CPPStatement> {
    TRef::new(CPPFunctionCall {
        function_expression: cpp_ident(funcname),
        template_argument_expressions: vec![],
        argument_expressions: args,
    })
}
fn cpp_methcall(
    object: TRef<dyn CPPExpression>,
    methname: &str,
    args: Vec<TRef<dyn CPPExpression>>,
) -> TRef<dyn CPPExpression> {
    TRef::new(CPPMethodCall {
        object_expression: object,
        method_name: methname.to_string(),
        template_argument_expressions: vec![],
        argument_expressions: args,
    })
}
fn cpp_methcall_stmt(
    object: TRef<dyn CPPExpression>,
    methname: &str,
    args: Vec<TRef<dyn CPPExpression>>,
) -> TRef<dyn CPPStatement> {
    TRef::new(CPPMethodCall {
        object_expression: object,
        method_name: methname.to_string(),
        template_argument_expressions: vec![],
        argument_expressions: args,
    })
}
fn cpp_str(value: &str) -> TRef<dyn CPPExpression> {
    let mut src: String = "".to_string();
    src.push('"');
    src.push_str(value); // TODO ESCAPING!
    src.push('"');
    cpp_src(src.as_str())
}

fn ref_type(target: TRef<dyn Type>) -> TRef<dyn Type> {
    TRef::new(ReferenceType {
        target_type: target,
    })
}
fn ptr_type(target: TRef<dyn Type>) -> TRef<dyn Type> {
    TRef::new(PointerType {
        target_type: target,
    })
}
fn const_type(target: TRef<dyn Type>) -> TRef<dyn Type> {
    TRef::new(ConstType {
        target_type: target,
    })
}
fn named_type(name: &str) -> TRef<dyn Type> {
    TRef::new(NamedType {
        type_name: name.to_string(),
    })
}
fn templated_type(target: TRef<dyn Type>, targs: Vec<TRef<dyn CPPExpression>>) -> TRef<dyn Type> {
    TRef::new(CPPTemplatedType {
        target_type: target,
        template_argument_expressions: targs,
    })
}
fn type_expression(target: TRef<dyn Type>) -> TRef<dyn CPPExpression> {
    TRef::new(CPPTypeExpression { the_type: target })
}
fn cpp_stmt_group(statements: Vec<TRef<dyn CPPStatement>>, spacing: u32) -> TRef<dyn CPPStatement> {
    TRef::new(CPPStatementGroup {
        statements: statements,
        spacing: spacing,
    })
}
fn cpp_foreach_channel(
    channel_count_expr: TRef<dyn CPPExpression>,
    stmt: TRef<dyn CPPStatement>,
) -> TRef<dyn CPPStatement> {
    TRef::new(CPPForLoop {
        init_statement: cpp_src("size_t channel = 0"),
        test_expression: TRef::new(CPPInfixExpression {
            symbol: "<".to_string(),
            argument_expressions: vec![CHANNEL_LOOP_VAR.clone(), channel_count_expr],
        }),
        update_statement: cpp_src("++channel"),
        body: stmt,
    })
}

//// Expression compilation

struct TOGVMCPPExpressionContext<'a> {
    variables: &'a HashMap<String, TRef<dyn CPPExpression>>,
    functions: &'a HashMap<String, Box<CPPableFunction>>,
    component_value_cppifier: ComponentValueCPPifierPtr<'a>,
}

type ComponentValueCPPifierPtr<'a> =
    &'a dyn Fn(&TOGVMCPPExpressionContext, &Expression) -> io::Result<TRef<dyn CPPExpression>>;
type CPPableFunction = dyn Fn(
    &TOGVMCPPExpressionContext,
    &Vec<TRef<Expression>>,
) -> io::Result<TRef<dyn CPPExpression>>;

impl TOGVMCPPExpressionContext<'_> {
    fn togvm_funcall_to_cpp(
        &self,
        function_name: &str,
        argument_expressions: &Vec<TRef<Expression>>,
    ) -> io::Result<TRef<dyn CPPExpression>> {
        match self.functions.get(function_name) {
            Some(cppable_function) => cppable_function(self, argument_expressions),
            None => compile_error2("togvm_funcall_to_cpp: Undefined function", function_name),
        }
    }

    fn togvm_expression_to_cpp(&self, expr: &Expression) -> io::Result<TRef<dyn CPPExpression>> {
        match expr {
            Expression::LiteralFloat { literal_value } => Ok(cpp_float(*literal_value)),
            Expression::Variable { variable_name } => match self.variables.get(&**variable_name) {
                Some(var_value_expr) => Ok(var_value_expr.clone()),
                None => {
                    compile_error2("togvm_expression_to_cpp: Undefined variable", variable_name)
                }
            },
            Expression::FunctionApplication {
                function_expression,
                argument_expressions,
            } => match &**function_expression {
                Expression::Variable { variable_name } => {
                    self.togvm_funcall_to_cpp(&*variable_name, argument_expressions)
                }
                _ => compile_error2(
                    "togvm_expression_to_cpp: Unhandled function expression type (non-Variable)",
                    function_expression.type_name(),
                ),
            },
            Expression::ComponentValue { .. } => (self.component_value_cppifier)(self, expr),
            Expression::IfElseChain {
                conditionals,
                default_value_expression,
            } => {
                let mut cpp_expr = self.togvm_expression_to_cpp(default_value_expression)?;
                let mut i = conditionals.len();
                while i > 0 {
                    i = i - 1;
                    let cond = conditionals.get(i).unwrap();
                    cpp_expr = TRef::new(CPPIfElseExpression {
                        condition_expression: self
                            .togvm_expression_to_cpp(&*cond.condition_expression)?,
                        when_true_expression: self
                            .togvm_expression_to_cpp(&*cond.value_expression)?,
                        when_false_expression: cpp_expr,
                    });
                }
                Ok(cpp_expr)
            }
            _ => compile_error2(
                "togvm_expression_to_cpp: Unhandled expression type",
                expr.type_name(),
            ),
        }
    }
}

////

/*
#[derive(Copy, Clone, Debug, PartialEq)]
struct TimeDelay {
    seconds: f64,
    samples: u32,
}
impl TimeDelay {
    fn is_zero(&self) -> bool {
        self.seconds == 0.0 && self.samples == 0
    }
    fn is_one_sample(&self) -> bool {
        self.seconds == 0.0 && self.samples == 1
    }
    fn zero() -> TimeDelay {
        TimeDelay {
            seconds: 0.0,
            samples: 0,
        }
    }
    fn n_samples(n: u32) -> TimeDelay {
        TimeDelay {
            seconds: 0.0,
            samples: n,
        }
    }
}

// This info is slightly different than that in an Expression::ComponentValue,
// and is for determining dependencies between components and workable block sizes
struct CompiledValueNode {
    name: String,
    dependent_count: u32,
    // Usually min/max delay will be both 0 or both 1 sample
    // (special case for 'previous value'?).
    // Arbitrary other values only make sense when target is a delay buffers.
    min_delay: TimeDelay,
    max_delay: TimeDelay,
}
*/

struct CPPVCVModuleClass {
    // Map component names to SOME_ENUM_VALUE
    component_number_names: HashMap<String, String>,
    class_definition: CPPClassDefinition,
}

lazy_static! {
    static ref STD_STRING_TYPE: TRef<dyn Type> = named_type("std::string");
    static ref VOID_TYPE: TRef<dyn Type> = named_type("void");
    static ref PROCESSARGS_CONST_REF_TYPE: TRef<dyn Type> =
        ref_type(const_type(named_type("ProcessArgs")));
    static ref PLUGIN_POINTER_TYPE: TRef<dyn Type> = ptr_type(named_type("Plugin"));
    static ref PUBLIC_MARKER: TRef<dyn CPPStatement> = TRef::new(CPPMemberVisibility::Public);
    static ref CHANNEL_LOOP_VAR: TRef<dyn CPPExpression> = cpp_ident("channel");
}

use crate::vcv;

use core::cmp::Ordering;

pub enum ValueNode {
    Input {
        // Value and channel count come directly from
    // an input or parameter component
    // Name is implied based on the node name!
    //component_name: String,
    //attribute_name: String,
    },
    Generated {
        channel_count_expression: TRef<Expression>,
        value_expression: TRef<Expression>,
    },
}

fn component_attribute_node_name(cn: &str, an: &str) -> String {
    format!("{}.{}", cn, an)
}

struct Range {
    min: f64,
    max: f64,
}
impl Range {
    fn is_zero(&self) -> bool {
        self.min == 0.0 && self.max == 0.0
    }
}

#[derive(Eq, PartialEq)]
enum MemoizationState {
    NotStarted,
    InProgress,
    Complete,
}

struct OrderedValueNode<'a> {
    node_name: String,
    count_state: MemoizationState,
    // How many other nodes does this one depend on?
    dependee_count: u32,
    max_delay_samples: u32,
    value_node: &'a ValueNode,
    // Is this a 'root' node that is needed even if not referenced by other nodes (e.g. an output)
    is_root: bool,
}
impl OrderedValueNode<'_> {
    fn is_used(&self) -> bool {
        self.is_root || self.count_state == MemoizationState::Complete
    }
}
impl PartialEq for OrderedValueNode<'_> {
    fn eq(&self, other: &Self) -> bool {
        self.dependee_count == other.dependee_count
    }
}
impl Eq for OrderedValueNode<'_> {}
impl PartialOrd for OrderedValueNode<'_> {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.dependee_count.cmp(&other.dependee_count))
    }
}
impl Ord for OrderedValueNode<'_> {
    fn cmp(&self, other: &Self) -> Ordering {
        self.dependee_count.cmp(&other.dependee_count)
    }
}

fn expression_value_range(expr: &TRef<Expression>) -> Range {
    match &**expr {
        Expression::LiteralFloat { literal_value } => Range {
            min: *literal_value,
            max: *literal_value,
        },
        // TODO: support http://ns.nuke24.net/TOGVM/Functions/Clamp( ... )
        _ => panic!("Can't determine range for {} expression", expr.type_name()),
    }
}

struct ValueNodeOrderer<'a> {
    nodes: HashMap<String, OrderedValueNode<'a>>,
}
impl<'a> ValueNodeOrderer<'a> {
    fn new() -> Self {
        Self {
            nodes: HashMap::new(),
        }
    }
    fn add_node(&mut self, node_name: &str, value_node: &'a ValueNode, is_root: bool) {
        self.nodes.insert(
            node_name.to_string(),
            OrderedValueNode {
                node_name: node_name.to_string(),
                count_state: MemoizationState::NotStarted,
                dependee_count: 0,
                max_delay_samples: 0,
                value_node: value_node,
                is_root: is_root,
            },
        );
    }

    fn indicate_node_max_delay_samples(&mut self, node_name: &String, max: f64) {
        if max < 0.0 {
            panic!(
                "Sub-zero delay passed to indicate_node_max_delay_samples( \"{}\", {}",
                node_name, max
            );
        }
        if max == 0.0 {
            return;
        }
        match self.nodes.get_mut(node_name) {
            None => panic!("No such node as {}", node_name),
            Some(node) => {
                node.max_delay_samples = std::cmp::max(max.ceil() as u32, node.max_delay_samples)
            }
        }
    }

    fn count_expression_dependees(&mut self, expr: &TRef<Expression>) -> u32 {
        match &**expr {
            Expression::LiteralFloat { .. } => 0,
            Expression::FunctionApplication {
                function_expression,
                argument_expressions,
            } => {
                let mut count = self.count_expression_dependees(&function_expression);
                for arg in argument_expressions {
                    count += self.count_expression_dependees(&arg);
                }
                count
            }
            Expression::ComponentValue {
                component_name,
                attribute_name,
                channel: _,
                delay_samples_expression,
            } => {
                let node_name = format!("{}.{}", component_name, attribute_name);
                let range = expression_value_range(&delay_samples_expression);
                self.indicate_node_max_delay_samples(&node_name, range.max);
                if range.min < 1.0 {
                    self.calculate_node_order(&node_name)
                } else {
                    0
                }
            }
            Expression::Variable { .. } => 0, // Function references, etc.
            Expression::IfElseChain {
                conditionals,
                default_value_expression,
            } => {
                let mut count = self.count_expression_dependees(&default_value_expression);
                for c in conditionals {
                    count += self.count_expression_dependees(&c.condition_expression);
                    count += self.count_expression_dependees(&c.value_expression);
                }
                count
            }
            _ => {
                panic!(
                    "count_expression_dependees no supporty {}",
                    Expression::type_name(&**expr)
                )
            }
        }
    }

    fn calculate_node_order(&mut self, node_name: &str) -> u32 {
        // Clone TRefs for expressions first
        // so Rust doesn't complain about multiple mutable references
        let (channel_count_expression, value_expression) = match self.nodes.get_mut(node_name) {
            None => panic!("No such node as {}", node_name),
            Some(node) => match node.count_state {
                MemoizationState::Complete => return node.dependee_count,
                MemoizationState::InProgress => panic!("Recursive depency in {}", node_name),
                MemoizationState::NotStarted => {
                    node.count_state = MemoizationState::InProgress;
                    match node.value_node {
                        ValueNode::Input { .. } => {
                            node.count_state = MemoizationState::Complete;
                            return node.dependee_count;
                        }
                        ValueNode::Generated {
                            channel_count_expression,
                            value_expression,
                        } => (channel_count_expression.clone(), value_expression.clone()),
                    }
                }
            },
        };

        let dependee_count = 1
            + self.count_expression_dependees(&channel_count_expression)
            + self.count_expression_dependees(&value_expression);

        let mut node = self.nodes.get_mut(node_name).unwrap();
        node.count_state = MemoizationState::Complete;
        node.dependee_count = dependee_count;
        dependee_count
    }
    fn get_ordered_nodes(&mut self) -> Vec<&OrderedValueNode> {
        let node_names: Vec<String> = self
            .nodes
            .iter()
            .filter(|(_k, v)| v.is_root)
            .map(|(k, _v)| k.clone())
            .collect();
        for name in &node_names {
            self.calculate_node_order(name);
        }
        let mut nodes: Vec<&OrderedValueNode> = self.nodes.values().collect();
        nodes.retain(|node| node.is_used());
        nodes.sort();
        nodes
    }
}

use crate::wordutil::{camel_case, const_case, upper_camel_case};

/** Used while compiling the module class.
 * Maps a value node name (e.g. 'gate.value')
 * to the corresponding input or parameter */
enum VCVInputish {
    Param {
        vcv_param_expr: TRef<dyn CPPExpression>,
    },
    Input {
        vcv_input_expr: TRef<dyn CPPExpression>,
    },
}

fn infix_cppable(name: &str, cppsym: &str) -> Box<CPPableFunction> {
    let _stored_name = name.to_string();
    let stored_sym = cppsym.to_string();
    Box::new(move |ctx, args| {
        let mut cpp_args = vec![];
        for arg in args {
            cpp_args.push(ctx.togvm_expression_to_cpp(arg)?);
        }
        Ok(TRef::new(CPPInfixExpression {
            symbol: stored_sym.clone(),
            argument_expressions: cpp_args,
        }))
    })
}
// Anything number, number -> bool
fn comparison_cppable(name: &str, cppsym: &str) -> Box<CPPableFunction> {
    infix_cppable(name, cppsym)
}
fn prefix_cppable(_name: &str, funcname: &str) -> Box<CPPableFunction> {
    // For now, just assume the right number of arguments has been passed in
    //let stored_name = name.to_string();
    let stored_funcexp = cpp_ident(funcname);
    Box::new(move |ctx, args| {
        let mut cpp_args = vec![];
        for arg in args {
            cpp_args.push(ctx.togvm_expression_to_cpp(arg)?);
        }
        Ok(TRef::new(CPPFunctionCall {
            function_expression: stored_funcexp.clone(),
            template_argument_expressions: vec![],
            argument_expressions: cpp_args,
        }))
    })
}

fn const_name(prefix: &str, rest: &str) -> String {
    const_case(&format!("{} {}", prefix, rest))
}

const VCV_COMPONENT_PREFIX: &str = "http://ns.nuke24.net/SynthGen2100/Panel/Component/VCV/";
const P0002_COMPONENT_PREFIX: &str = "http://ns.nuke24.net/SynthGen2100/Panel/Component/P0002/";

fn component_to_cpp_class_name(class_name: &str) -> Option<String> {
    match class_name {
        "http://ns.nuke24.net/SynthGen2100/Panel/Component/VCV/MediumRedLight" => {
            Some("MediumLight<RedLight>".to_string())
        }
        _ if class_name.starts_with(VCV_COMPONENT_PREFIX) => {
            Some(class_name[VCV_COMPONENT_PREFIX.len()..].to_string())
        }
        _ if class_name.starts_with(P0002_COMPONENT_PREFIX) => Some(format!(
            "sg2100::vcv::{}",
            &class_name[P0002_COMPONENT_PREFIX.len()..]
        )),
        _ => None,
    }
}

struct VCVPluginGenerator {
    used_identifiers: HashSet<String>,
}
impl VCVPluginGenerator {
    fn new_identifier(&mut self, sugg: &str) -> String {
        let mut how_about = format!("{}", sugg);
        let mut number = 1;
        while self.used_identifiers.contains(&how_about) {
            number = number + 1;
            how_about = format!("{}_{}", sugg, number);
        }
        self.used_identifiers.insert(how_about.clone());
        how_about
    }

    fn new_const_name(&mut self, prefix: &str, postfix: &str) -> String {
        self.new_identifier(&const_name(prefix, postfix))
    }

    pub fn vcv_module_config_to_cpp(
        &mut self,
        vcvmod: &DevicePrototype,
        class_name_suggestion: &str,
    ) -> io::Result<CPPVCVModuleClass> {
        let mut input_enum_names: Vec<String> = vec![];
        let mut output_enum_names: Vec<String> = vec![];
        let mut param_enum_names: Vec<String> = vec![];
        let mut light_enum_names: Vec<String> = vec![];

        //// Pre-process components

        let mut component_number_names = HashMap::<String, String>::new();
        // Map "componentX.attributeY" => VCVInputish
        let mut inputishes = HashMap::<String, VCVInputish>::new();
        // Map "outputX" to "outputX.value"
        let mut output_value_node_names = HashMap::<String, String>::new();
        let mut light_brightness_node_names = HashMap::<String, String>::new();
        let mut root_node_names = HashSet::<String>::new();
        let mut value_nodes = HashMap::<String, ValueNode>::new();

        let vcv_inputs_expr = cpp_ident("inputs");
        let vcv_params_expr = cpp_ident("params");

        for component in &vcvmod.components {
            match &**component {
                DeviceComponent::Param { name } => {
                    let number_name = self.new_const_name("PARAM", &name);
                    component_number_names.insert(name.clone(), number_name.clone());
                    param_enum_names.push(number_name.clone());
                    inputishes.insert(
                        component_attribute_node_name(name, "value"),
                        VCVInputish::Param {
                            vcv_param_expr: cpp_subscript(
                                vcv_params_expr.clone(),
                                cpp_ident(&number_name),
                            ),
                        },
                    );
                    value_nodes.insert(
                        component_attribute_node_name(name, "value"),
                        ValueNode::Input {},
                    );
                }
                DeviceComponent::Input { name } => {
                    let number_name = self.new_const_name("IN", &name);
                    component_number_names.insert(name.clone(), number_name.clone());
                    input_enum_names.push(number_name.clone());
                    inputishes.insert(
                        component_attribute_node_name(name, "value"),
                        VCVInputish::Input {
                            vcv_input_expr: cpp_subscript(
                                vcv_inputs_expr.clone(),
                                cpp_ident(&number_name),
                            ),
                        },
                    );
                    value_nodes.insert(
                        component_attribute_node_name(name, "value"),
                        ValueNode::Input {},
                    );
                }
                DeviceComponent::InternalBuffer {
                    name,
                    channel_count_expression,
                    value_expression,
                } => {
                    value_nodes.insert(
                        component_attribute_node_name(name, "value"),
                        ValueNode::Generated {
                            channel_count_expression: channel_count_expression.clone(),
                            value_expression: value_expression.clone(),
                        },
                    );
                }
                DeviceComponent::Output {
                    name,
                    channel_count_expression,
                    value_expression,
                } => {
                    let number_name = self.new_const_name("OUT", &name);
                    component_number_names.insert(name.clone(), number_name.clone());
                    output_enum_names.push(number_name);

                    let value_node_name = component_attribute_node_name(name, "value");
                    output_value_node_names.insert(name.clone(), value_node_name.clone());
                    root_node_names.insert(value_node_name);

                    value_nodes.insert(
                        component_attribute_node_name(name, "value"),
                        ValueNode::Generated {
                            channel_count_expression: channel_count_expression.clone(),
                            value_expression: value_expression.clone(),
                        },
                    );
                }
                DeviceComponent::Light {
                    name,
                    brightness_expression,
                } => {
                    let number_name = self.new_const_name("LIGHT", &name);
                    component_number_names.insert(name.clone(), number_name.clone());
                    light_enum_names.push(number_name);

                    let brightness_node_name = component_attribute_node_name(name, "brightness");
                    light_brightness_node_names.insert(name.clone(), brightness_node_name.clone());
                    root_node_names.insert(brightness_node_name);

                    value_nodes.insert(
                        component_attribute_node_name(name, "brightness"),
                        ValueNode::Generated {
                            channel_count_expression: TRef::new(Expression::LiteralFloat {
                                literal_value: 1.0,
                            }),
                            value_expression: brightness_expression.clone(),
                        },
                    );
                }
            }
        }

        //// Generate component enums

        let num_params_name = self.new_identifier("NUM_PARAMS");
        let num_inputs_name = self.new_identifier("NUM_INPUTS");
        let num_outputs_name = self.new_identifier("NUM_OUTPUTS");
        let num_lights_name = self.new_identifier("NUM_LIGHTS");

        param_enum_names.push(num_params_name.clone());
        input_enum_names.push(num_inputs_name.clone());
        output_enum_names.push(num_outputs_name.clone());
        light_enum_names.push(num_lights_name.clone());

        let param_ids_enum = TRef::new(CPPEnumDefinition {
            enum_name: "ParamIDs".to_string(),
            value_names: param_enum_names,
        });
        let input_ids_enum = TRef::new(CPPEnumDefinition {
            enum_name: "InputIDs".to_string(),
            value_names: input_enum_names,
        });
        let output_ids_enum = TRef::new(CPPEnumDefinition {
            enum_name: "OutputIDs".to_string(),
            value_names: output_enum_names,
        });
        let light_ids_enum = TRef::new(CPPEnumDefinition {
            enum_name: "LightIDs".to_string(),
            value_names: light_enum_names,
        });

        //// Pre-process value nodes

        // Node name => various info
        let mut channel_count_varnames = HashMap::<String, String>::new();
        let mut channel_count_vars = HashMap::<String, TRef<dyn CPPExpression>>::new();
        let mut node_varnames = HashMap::<String, String>::new();
        let mut node_vars = HashMap::<String, TRef<dyn CPPExpression>>::new();

        for (name, _node) in &value_nodes {
            let channel_count_varname =
                self.new_identifier(&camel_case(&format!("{} channel count", &name)));
            channel_count_varnames.insert(name.clone(), channel_count_varname.clone());
            channel_count_vars.insert(name.clone(), cpp_ident(&channel_count_varname));

            let node_varname = self.new_identifier(&camel_case(&format!("{} node", &name)));
            node_varnames.insert(name.clone(), node_varname.clone());
            node_vars.insert(name.clone(), cpp_ident(&node_varname));
        }

        //// The complicated stuff

        let mut node_instance_vars: Vec<TRef<dyn CPPStatement>> = vec![];
        let mut process_statement_groups: Vec<TRef<dyn CPPStatement>> = vec![];

        let mut orderer = ValueNodeOrderer::new();
        for (name, node) in &value_nodes {
            orderer.add_node(&name, &node, root_node_names.contains(name));
        }
        let ordered_nodes = orderer.get_ordered_nodes();

        let mut togvm_variable_cpp_expressions = HashMap::<String, TRef<dyn CPPExpression>>::new();
        togvm_variable_cpp_expressions.insert(
            crate::names::SAMPLE_RATE.to_string(),
            cpp_ident("args.sampleRate"),
        );

        ////

        let mut togvm_function_cppables = HashMap::<String, Box<CPPableFunction>>::new();
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/IsGreaterThan".to_string(),
            comparison_cppable("IsGreaterThan", ">"),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/IsLesserThanOrEqualTo".to_string(),
            comparison_cppable("IsLesserThanOrEqualTo", "<="),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/And".to_string(),
            comparison_cppable("IsLesserThanOrEqualTo", "&&"),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/Add".to_string(),
            infix_cppable("Add", "+"),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/Subtract".to_string(),
            infix_cppable("Subtract", "-"),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/Multiply".to_string(),
            infix_cppable("Multiply", "*"),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/Divide".to_string(),
            infix_cppable("Divide", "/"),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/FlooredDivisionModulo".to_string(),
            prefix_cppable(
                "FlooredDivisionModulo",
                "sg2100::math::flooredDivisionModulo",
            ),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/Exponentiate".to_string(),
            prefix_cppable("Exponentiate", "std::pow"),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/SynthGen2100/Functions/Sine".to_string(),
            prefix_cppable("Sine", "std::sin"),
        );

        let component_value_cppifier: ComponentValueCPPifierPtr = &|ctx, expr| match expr {
            Expression::ComponentValue {
                component_name,
                attribute_name,
                channel: ComponentValueChannel::ChannelCount,
                delay_samples_expression,
            } => {
                let target_node_name = format!("{}.{}", component_name, attribute_name);
                let delay_range = expression_value_range(&delay_samples_expression);
                if !delay_range.is_zero() {
                    return compile_error2(
                        "Can't use delay when referencing channel count for '{}'",
                        &target_node_name,
                    );
                }
                match channel_count_vars.get(&target_node_name) {
                    None => compile_error2(
                        "No channel count variable for '{}' when needed",
                        &target_node_name,
                    ),
                    Some(var) => Ok(var.clone()),
                }
            }
            Expression::ComponentValue {
                component_name,
                attribute_name,
                channel,
                delay_samples_expression,
            } if match channel {
                ComponentValueChannel::Min => true,
                ComponentValueChannel::Max => true,
                ComponentValueChannel::Sum => true,
                ComponentValueChannel::Specific { .. } => true,
                ComponentValueChannel::Corresponding => true,
                _ => false,
            } =>
            {
                // Anything that can be got by a method call on ValueNode
                let target_node_name = format!("{}.{}", component_name, attribute_name);
                let (methinfix, channel_expression) = match channel {
                    ComponentValueChannel::Min => (
                        "Min",
                        channel_count_vars.get(&target_node_name).unwrap().clone(),
                    ),
                    ComponentValueChannel::Max => (
                        "Max",
                        channel_count_vars.get(&target_node_name).unwrap().clone(),
                    ),
                    ComponentValueChannel::Sum => (
                        "Sum",
                        channel_count_vars.get(&target_node_name).unwrap().clone(),
                    ),
                    ComponentValueChannel::Specific { channel_number } => {
                        ("Value", cpp_int(*channel_number as i64))
                    }
                    ComponentValueChannel::Corresponding => ("Value", CHANNEL_LOOP_VAR.clone()),

                    /* Makes no sense in this context lol
                    ComponentValueChannel::ChannelCount => {
                    cpp_ident(channel_count_varnames.get(target_node_name).unwrap())
                    }
                    */
                    _ => compile_error2(
                        "Unsupported component value channel",
                        &format!("{:?}", channel),
                    )?,
                };
                match node_vars.get(&target_node_name) {
                    None => compile_error2(
                        "No ValueNode variable for '{}' when needed",
                        &target_node_name,
                    ),
                    // TODO: Separate methods when integer offset
                    // TODO: Separate methods when zero offset
                    Some(node_var) => Ok(cpp_methcall(
                        node_var.clone(),
                        &format!("getInterpolated{}", methinfix),
                        vec![
                            channel_expression,
                            ctx.togvm_expression_to_cpp(delay_samples_expression)?,
                        ],
                    )),
                }
            }
            _ => compile_error("Non-ComponentValue expression passed to component value CPPifier"),
        };
        let togvm_cpp_expression_context = TOGVMCPPExpressionContext {
            variables: &togvm_variable_cpp_expressions,
            functions: &togvm_function_cppables,
            component_value_cppifier: component_value_cppifier,
        };

        process_statement_groups.push(TRef::new(CPPStatementGroup {
            statements: ordered_nodes
                .iter()
                .map(|onode| {
                    let node_name = &onode.node_name;
                    let node_varname = node_varnames.get(node_name).unwrap();
                    TRef::new(CPPMethodCall {
                        object_expression: cpp_ident(node_varname),
                        method_name: "step".to_string(),
                        template_argument_expressions: vec![],
                        argument_expressions: vec![],
                    }) as TRef<dyn CPPStatement>
                })
                .collect(),
            spacing: 0,
        }));

        let mut calculation_statements: Vec<TRef<dyn CPPStatement>> = vec![];
        for onode in &ordered_nodes {
            let node_name = &onode.node_name;
            let channel_count_varname = channel_count_varnames.get(node_name).unwrap();
            let node_varname = node_varnames.get(node_name).unwrap();
            let node_expr = cpp_ident(node_varname);
            node_instance_vars.push(TRef::new(CPPVariableDeclaration {
                variable_name: node_varname.clone(),
                variable_type: templated_type(
                    named_type("sg2100::ValueNode"),
                    vec![
                        type_expression(named_type("float")),
                        cpp_src("rack::engine::PORT_MAX_CHANNELS /* TODO: only if needed */"),
                        TRef::new(IntLiteral {
                            literal_value: onode.max_delay_samples as i64 + 1,
                        }),
                    ],
                ),
            }));

            let mut node_calculation_statements: Vec<TRef<dyn CPPStatement>> = vec![];
            node_calculation_statements.push(TRef::new(CPPVariableDeclarationWithSet {
                variable_name: channel_count_varname.to_string(),
                variable_type: named_type("size_t"),
                value_expression: match onode.value_node {
                    ValueNode::Generated {
                        channel_count_expression,
                        ..
                    } => togvm_cpp_expression_context
                        .togvm_expression_to_cpp(channel_count_expression)?,
                    ValueNode::Input { .. } => match inputishes.get(node_name) {
                        None => panic!("No inputish for {}", &node_name),
                        Some(VCVInputish::Input { vcv_input_expr }) => TRef::new(CPPMethodCall {
                            object_expression: vcv_input_expr.clone(),
                            method_name: "getChannels".to_string(),
                            template_argument_expressions: vec![],
                            argument_expressions: vec![],
                        }),
                        Some(VCVInputish::Param { .. }) => cpp_int(1),
                    },
                },
            }));

            let value_expr: TRef<dyn CPPExpression> = match onode.value_node {
                ValueNode::Input {} => match inputishes.get(node_name) {
                    None => panic!("No inputish for {}", &node_name),
                    Some(VCVInputish::Input { vcv_input_expr }) => TRef::new(CPPMethodCall {
                        object_expression: vcv_input_expr.clone(),
                        method_name: "getVoltage".to_string(),
                        template_argument_expressions: vec![],
                        argument_expressions: vec![CHANNEL_LOOP_VAR.clone()],
                    }),
                    Some(VCVInputish::Param { vcv_param_expr }) => TRef::new(CPPMethodCall {
                        object_expression: vcv_param_expr.clone(),
                        method_name: "getValue".to_string(),
                        template_argument_expressions: vec![],
                        argument_expressions: vec![],
                    }),
                },
                ValueNode::Generated {
                    value_expression, ..
                } => {
                    togvm_cpp_expression_context.togvm_expression_to_cpp(value_expression)?
                    //cpp_src("0.0 /* TODO */")
                }
            };
            node_calculation_statements.push(cpp_foreach_channel(
                cpp_ident(channel_count_varname),
                TRef::new(CPPMethodCall {
                    object_expression: node_expr,
                    method_name: "setCurrentValue".to_string(),
                    template_argument_expressions: vec![],
                    argument_expressions: vec![CHANNEL_LOOP_VAR.clone(), value_expr],
                }),
            ));
            calculation_statements.push(cpp_stmt_group(node_calculation_statements, 0));
        }
        process_statement_groups.push(cpp_stmt_group(calculation_statements, 1));

        //// Set output and lights

        let mut output_statements: Vec<TRef<dyn CPPStatement>> = vec![];
        for component in &vcvmod.components {
            match &**component {
                DeviceComponent::Output { name, .. } => {
                    let node_name: &str = &output_value_node_names.get(name).unwrap();
                    let channel_count_varname = channel_count_varnames.get(node_name).unwrap();
                    let node_varname: &str = &node_varnames.get(node_name).unwrap();
                    let output_var = cpp_subscript(
                        cpp_ident("outputs"),
                        cpp_ident(component_number_names.get(name).unwrap()),
                    );
                    let channel_count_var = cpp_ident(channel_count_varname);

                    output_statements.push(cpp_methcall_stmt(
                        output_var.clone(),
                        "setChannels",
                        vec![channel_count_var.clone()],
                    ));
                    output_statements.push(cpp_foreach_channel(
                        channel_count_var,
                        cpp_methcall_stmt(
                            output_var,
                            "setVoltage",
                            vec![
                                cpp_methcall(
                                    cpp_ident(node_varname),
                                    "getCurrentValue",
                                    vec![CHANNEL_LOOP_VAR.clone()],
                                ),
                                CHANNEL_LOOP_VAR.clone(),
                            ],
                        ),
                    ));
                }
                DeviceComponent::Light { name, .. } => {
                    // TODO: Probably warn if a light node
                    // has more than one channel.
                    let brightness_node_name: &str =
                        &light_brightness_node_names.get(name).unwrap();

                    let brightness_node_var = match node_vars.get(brightness_node_name) {
                        None => compile_error2(
                            "Hmm, no brightness node registered for ",
                            &brightness_node_name,
                        ),
                        Some(var) => Ok(var),
                    }?;
                    let light_var = cpp_subscript(
                        cpp_ident("lights"),
                        cpp_ident(component_number_names.get(name).unwrap()),
                    );
                    output_statements.push(cpp_methcall_stmt(
                        light_var,
                        "setBrightness",
                        vec![cpp_methcall(
                            brightness_node_var.clone(),
                            "getCurrentValue",
                            vec![cpp_int(0)],
                        )],
                    ));
                }
                DeviceComponent::Input { .. } => {}
                DeviceComponent::Param { .. } => {}
                DeviceComponent::InternalBuffer { .. } => {}
            }
        }
        process_statement_groups.push(cpp_stmt_group(output_statements, 0));

        let process_function_def = CPPFunctionDefinition {
            function_name: "process".to_string(),
            return_type: VOID_TYPE.clone(),
            is_override: true,
            parameters: vec![CPPVariableDeclaration {
                variable_name: "args".to_string(),
                variable_type: PROCESSARGS_CONST_REF_TYPE.clone(),
            }],
            statements: vec![cpp_stmt_group(process_statement_groups, 1)],
            ..Default::default()
        };

        //// End complicated stuff

        let class_name = self.new_identifier(&upper_camel_case(&class_name_suggestion));
        let class_def = CPPClassDefinition {
            metaclass_name: "class".to_string(),
            class_name: class_name.clone(),
            parents: vec![CPPClassParent {
                is_public: true,
                class_name: "Module".to_string(),
            }],
            members: vec![
                PUBLIC_MARKER.clone(),
                param_ids_enum,
                input_ids_enum,
                output_ids_enum,
                light_ids_enum,
                TRef::new(CPPClassDefinition {
                    metaclass_name: "struct".to_string(),
                    class_name: "ConstructionParams".to_string(),
                    parents: vec![],
                    members: vec![],
                }),
                cpp_stmt_group(node_instance_vars, 0),
                TRef::new(CPPConstructorDefinition {
                    class_name: class_name.clone(),
                    parameters: vec![CPPVariableDeclaration {
                        variable_name: "params".to_string(),
                        variable_type: ref_type(const_type(named_type("ConstructionParams"))),
                    }],
                    initializers: vec![],
                    statements: vec![
                        TRef::new(CPPFunctionCall {
                            function_expression: cpp_ident("config"),
                            argument_expressions: vec![
                                cpp_ident(&num_params_name),
                                cpp_ident(&num_inputs_name),
                                cpp_ident(&num_outputs_name),
                                cpp_ident(&num_lights_name),
                            ],
                            ..Default::default()
                        }),
                        // TODO initialize inputs, outputs, etc
                    ],
                }),
                TRef::new(process_function_def),
            ],
        };

        Ok(CPPVCVModuleClass {
            component_number_names: component_number_names,
            class_definition: class_def,
        })
    }

    fn collect_widget_init_statements(
        &self,
        pos: &WidgetPosition,
        widget: &Widget,
        component_ids: &HashMap<String, TRef<dyn CPPExpression>>,
        into: &mut Vec<TRef<dyn CPPStatement>>,
    ) -> io::Result<()> {
        match widget {
            Widget::Decoration { class_name } => into.push(cpp_funcall_stmt(
                "addChild",
                vec![cpp_template_funcall(
                    "createWidgetCentered",
                    vec![cpp_ident(&component_to_cpp_class_name(class_name).unwrap())],
                    vec![cpp_funcall(
                        "Vec",
                        vec![cpp_float(pos.x as f64), cpp_float(pos.y as f64)],
                    )],
                )],
            )),
            Widget::Label { class_name, text } => into.push(cpp_funcall_stmt(
                "addChild",
                vec![cpp_template_funcall(
                    "sg2100::vcv::createLabelCentered",
                    vec![cpp_ident(&component_to_cpp_class_name(class_name).unwrap())],
                    vec![
                        cpp_funcall(
                            "Vec",
                            vec![cpp_float(pos.x as f64), cpp_float(pos.y as f64)],
                        ),
                        cpp_str(&text),
                    ],
                )],
            )),
            // TODO: Params
            Widget::Input { name, class_name } => into.push(cpp_funcall_stmt(
                "addInput",
                vec![cpp_template_funcall(
                    "createInputCentered",
                    vec![cpp_ident(&component_to_cpp_class_name(class_name).unwrap())],
                    vec![
                        cpp_funcall(
                            "Vec",
                            vec![cpp_float(pos.x as f64), cpp_float(pos.y as f64)],
                        ),
                        cpp_ident("module"),
                        component_ids.get(name).unwrap().clone(),
                    ],
                )],
            )),
            Widget::Output { name, class_name } => into.push(cpp_funcall_stmt(
                "addOutput",
                vec![cpp_template_funcall(
                    "createOutputCentered",
                    vec![cpp_ident(&component_to_cpp_class_name(class_name).unwrap())],
                    vec![
                        cpp_funcall(
                            "Vec",
                            vec![cpp_float(pos.x as f64), cpp_float(pos.y as f64)],
                        ),
                        cpp_ident("module"),
                        component_ids.get(name).unwrap().clone(),
                    ],
                )],
            )),
            Widget::Light { name, class_name } => into.push(cpp_funcall_stmt(
                "addChild",
                vec![cpp_template_funcall(
                    "createLightCentered",
                    vec![cpp_ident(&component_to_cpp_class_name(class_name).unwrap())],
                    vec![
                        cpp_funcall(
                            "Vec",
                            vec![cpp_float(pos.x as f64), cpp_float(pos.y as f64)],
                        ),
                        cpp_ident("module"),
                        component_ids.get(name).unwrap().clone(),
                    ],
                )],
            )),
            Widget::Panel { widgets, .. } => {
                for w in widgets {
                    self.collect_widget_init_statements(
                        &(pos + &w.position),
                        &w.widget,
                        component_ids,
                        into,
                    )?;
                }
            }
            _ => {
                return compile_error(&format!(
                    "Don't know how to recurse into widget type '{}'",
                    widget.type_name()
                ));
            }
        }
        Ok(())
    }

    pub fn widget_to_vcv_cpp(
        &mut self,
        widget: &Widget,
        // Idea for future: We cooooould maybe pass component name => numbers
        // in a std::map<string, size_t> in the parameters!
        // When we wouldn't need module_class, here.
        component_ids: &HashMap<String, TRef<dyn CPPExpression>>,
        class_name_suggestion: &str,
    ) -> io::Result<CPPClassDefinition> {
        let mut init_statements: Vec<TRef<dyn CPPStatement>> = vec![];
        init_statements.push(cpp_funcall_stmt("setModule", vec![cpp_ident("module")]));
        init_statements.push(cpp_src_stmt(&format!(
            // TODO Make a proper CPPLiteralString class
            "setPanel(APP->window->loadSvg(asset::plugin(pluginInstance, \"{}\")));",
            "res/3GridBlank.svg" // TODO: Generate an SVG based on panel width
        )));

        self.collect_widget_init_statements(
            &WidgetPosition { x: 0.0, y: 0.0 },
            widget,
            &component_ids,
            &mut init_statements,
        )?;

        let class_name = self
            .new_identifier(&upper_camel_case(class_name_suggestion))
            .to_string();

        Ok(CPPClassDefinition {
            metaclass_name: "class".to_string(),
            class_name: class_name.clone(),
            parents: vec![CPPClassParent {
                is_public: true,
                class_name: "ModuleWidget".to_string(),
            }],
            members: vec![
                PUBLIC_MARKER.clone(),
                TRef::new(CPPClassDefinition {
                    metaclass_name: "struct".to_string(),
                    class_name: "ConstructionParams".to_string(),
                    parents: vec![],
                    members: vec![],
                }),
                TRef::new(CPPConstructorDefinition {
                    class_name: class_name.clone(),
                    parameters: vec![
                        CPPVariableDeclaration {
                            variable_name: "module".to_string(),
                            variable_type: ptr_type(named_type("Module")),
                        },
                        CPPVariableDeclaration {
                            variable_name: "params".to_string(),
                            variable_type: ref_type(const_type(named_type("ConstructionParams"))),
                        },
                    ],
                    initializers: vec![],
                    statements: init_statements,
                }),
            ],
        })
    }

    pub fn generate_plugin_cpp(
        &mut self,
        plugin: &vcv::Plugin,
    ) -> io::Result<TRef<dyn CPPStatement>> {
        let mut module_class_names = HashMap::<String, String>::new();
        let mut module_component_ids =
            HashMap::<String, HashMap<String, TRef<dyn CPPExpression>>>::new();

        let mut classes: Vec<TRef<dyn CPPStatement>> = vec![];

        let includes: Vec<TRef<dyn CPPStatement>> = vec![
            cpp_quoted_include("plugin.hpp"),
            cpp_quoted_include("sg2100/createvcvmodel.hpp"),
            cpp_quoted_include("sg2100/math.hpp"),
            cpp_quoted_include("sg2100/ValueNode.hpp"),
            cpp_quoted_include("sg2100/vcv/PortFrame.hpp"),
            cpp_quoted_include("sg2100/vcv/helpers.hpp"),
        ];

        let mut plugin_init_statements: Vec<TRef<dyn CPPStatement>> =
            vec![TRef::new(VariableSet {
                variable_name: "pluginInstance".to_string(),
                value_expression: TRef::new(VariableGet {
                    variable_name: "p".to_string(),
                }),
            })];

        for (k, device) in &plugin.devices {
            let module_compiled = self.vcv_module_config_to_cpp(device, &k)?;
            let module_class_name = module_compiled.class_definition.class_name.clone();

            let mut component_ids = HashMap::<String, TRef<dyn CPPExpression>>::new();
            for (name, number_name) in &module_compiled.component_number_names {
                component_ids.insert(
                    name.clone(),
                    cpp_ident(&format!("{}::{}", &module_class_name, number_name)),
                );
            }

            module_class_names.insert(k.clone(), module_class_name);
            classes.push(TRef::new(module_compiled.class_definition));
            module_component_ids.insert(k.clone(), component_ids);
        }

        // Could create 1-1 widget to widget class
        // and parameterize them, but who cares.
        // Easier to just generate one per model for now.

        for (model_slug, mode) in &plugin.models {
            // TODO: Proper handling of missing keys and
            // return an Err instead of panicing
            let widget_class = plugin.panels.get(&mode.widget_class_key).unwrap();
            let module_class_name = module_class_names.get(&mode.module_class_key).unwrap();
            let module_component_ids = module_component_ids.get(&mode.module_class_key).unwrap();

            let widget_compiled =
                self.widget_to_vcv_cpp(&widget_class, &module_component_ids, "some widget")?;

            plugin_init_statements.push(TRef::new(CPPFunctionCall {
                function_expression: cpp_src("p->addModel"),
                argument_expressions: vec![TRef::new(CPPFunctionCall {
                    function_expression: cpp_src("sg2100::createVcvModel"),
                    template_argument_expressions: vec![
                        cpp_ident(&module_class_name),
                        cpp_ident(&widget_compiled.class_name),
                    ],
                    argument_expressions: vec![
                        cpp_str(&model_slug),
                        TRef::new(CPPStructInitializer {
                            value_expressions: vec![],
                        }),
                        TRef::new(CPPStructInitializer {
                            value_expressions: vec![],
                        }),
                    ],
                })],
                ..Default::default()
            }));

            classes.push(TRef::new(widget_compiled));
        }

        let plugin_instance_global = CPPVariableDeclaration {
            variable_name: "pluginInstance".to_string(),
            variable_type: PLUGIN_POINTER_TYPE.clone(),
        };

        let plugin_init_function = CPPFunctionDefinition {
            function_name: "init".to_string(),
            return_type: VOID_TYPE.clone(),
            parameters: vec![CPPVariableDeclaration {
                variable_name: "p".to_string(),
                variable_type: PLUGIN_POINTER_TYPE.clone(),
            }],
            statements: plugin_init_statements,
            ..Default::default()
        };

        let mut statements: Vec<TRef<dyn CPPStatement>> = vec![];
        statements.push(cpp_stmt_group(includes, 0));
        statements.append(&mut classes);
        statements.push(TRef::new(plugin_instance_global));
        statements.push(TRef::new(plugin_init_function));

        Ok(cpp_stmt_group(statements, 1))
    }

    fn new() -> Self {
        Self {
            used_identifiers: HashSet::new(),
        }
    }
}

pub fn generate_plugin_cpp() -> io::Result<()> {
    let stdout = io::stdout();
    let mut stdout_handle = stdout.lock();
    let mut cpp_writer = BasicCPPWriter {
        writer: &mut stdout_handle,
        current_indent: 0,
    };

    cpp_writer.write_stmt(
        &*VCVPluginGenerator::new()
            .generate_plugin_cpp(&crate::vcvtestmodule::make_test_plugin())?,
    )
}
