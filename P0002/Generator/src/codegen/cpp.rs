// Generic CPP code-generation

use crate::model::expression::Expression as TvmExpression;
use crate::util::TRef;
use std::collections::HashMap;
use std::io::{Error, ErrorKind};

pub type CppExprRef = TRef<dyn Expression>;

pub struct Float32Literal {
    pub literal_value: f32,
}
pub struct IntLiteral {
    pub literal_value: i64,
}
pub struct VariableSet {
    pub variable_name: String,
    pub value_expression: CppExprRef,
}
pub struct VariableGet {
    pub variable_name: String,
}
pub struct SourceExpr {
    pub source_text: String,
}
pub struct FunctionCall {
    pub function_expression: CppExprRef,
    pub template_argument_expressions: Vec<CppExprRef>,
    pub argument_expressions: Vec<CppExprRef>,
}
pub struct SubscriptExpression {
    pub object_expression: CppExprRef,
    pub key_expression: CppExprRef,
}
pub struct MethodCall {
    pub object_expression: CppExprRef,
    pub method_name: String,
    pub template_argument_expressions: Vec<CppExprRef>,
    pub argument_expressions: Vec<CppExprRef>,
}
pub struct InfixExpression {
    pub symbol: String,
    pub argument_expressions: Vec<CppExprRef>,
}
pub struct IfElseExpression {
    pub condition_expression: CppExprRef,
    pub when_true_expression: CppExprRef,
    pub when_false_expression: CppExprRef,
}
impl Default for FunctionCall {
    fn default() -> Self {
        Self {
            function_expression: TRef::new(SourceExpr {
                source_text: "please compile error".to_string(),
            }),
            template_argument_expressions: vec![],
            argument_expressions: vec![],
        }
    }
}
pub struct ForLoop {
    // Maybe those should be InlineStatements or something idk
    pub init_statement: CppExprRef,
    pub test_expression: CppExprRef,
    pub update_statement: CppExprRef,
    pub body: TRef<dyn Statement>,
}

use std::io;

use std::io::{Cursor, Read, Seek, SeekFrom};

pub trait Expression: Send + Sync {
    fn emit_cpp_expr(&self, stream: &mut dyn CppWriter) -> io::Result<()>;
    fn to_string(&self) -> String {
        let mut c = Cursor::new(Vec::new());
        let mut writer = BasicCppWriter {
            writer: &mut c,
            current_indent: 0,
        };
        self.emit_cpp_expr(&mut writer).unwrap();
        c.seek(SeekFrom::Start(0)).unwrap();
        // Note: This might not work; it hasn't been tested.
        let mut out = String::new();
        c.read_to_string(&mut out).unwrap();
        out.to_string()
    }
}
pub trait Statement: Send + Sync {
    fn emit_cpp_stmt(&self, stream: &mut dyn CppWriter) -> io::Result<()>;
}

pub struct StatementGroup {
    pub statements: Vec<TRef<dyn Statement>>,
    pub spacing: u32,
}

pub struct VariableDeclaration {
    pub variable_name: String,
    pub variable_type: TRef<dyn Type>,
}
pub struct VariableDeclarationWithSet {
    pub variable_name: String,
    pub variable_type: TRef<dyn Type>,
    pub value_expression: CppExprRef,
}

pub struct ClassParent {
    pub is_public: bool,
    pub class_name: String,
}

pub enum IncludeStyle {
    ANGLED,
    QUOTED,
}

pub struct IncludeStatement {
    pub style: IncludeStyle,
    pub path: String,
}

pub struct MemberInitializer {
    pub member_name: String,
    pub argument_expressions: Vec<CppExprRef>,
}

pub struct FunctionDefinition {
    pub function_name: String,
    pub parameters: Vec<VariableDeclaration>,
    pub statements: Vec<TRef<dyn Statement>>,
    pub return_type: TRef<dyn Type>,
    pub is_override: bool,
}
impl Default for FunctionDefinition {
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

pub struct ConstructorDefinition {
    pub class_name: String,
    pub parameters: Vec<VariableDeclaration>,
    pub statements: Vec<TRef<dyn Statement>>,
    pub initializers: Vec<MemberInitializer>,
}
pub enum MemberVisibility {
    Public,
    Private,
    Protected,
}
impl Statement for MemberVisibility {
    fn emit_cpp_stmt(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        stream.delta_indent(-1);
        stream.begin_line()?;
        stream.write(match self {
            MemberVisibility::Public => b"public:",
            MemberVisibility::Protected => b"protected:",
            MemberVisibility::Private => b"public:",
        })?;
        stream.end_line()?;
        stream.delta_indent(1);
        Ok(())
    }
}

pub struct ClassDefinition {
    /// "struct" or "class"
    pub metaclass_name: String,
    pub class_name: String,
    pub parents: Vec<ClassParent>,
    pub members: Vec<TRef<dyn Statement>>,
}

pub struct EnumDefinition {
    pub enum_name: String,
    pub value_names: Vec<String>,
}

pub trait Type: Expression {}
pub struct NamedType {
    type_name: String,
}
pub struct ConstType {
    target_type: TRef<dyn Type>,
}
pub struct PointerType {
    target_type: TRef<dyn Type>,
}
pub struct ReferenceType {
    target_type: TRef<dyn Type>,
}
pub struct TemplatedType {
    target_type: TRef<dyn Type>,
    template_argument_expressions: Vec<CppExprRef>,
}

pub struct StructInitializer {
    pub value_expressions: Vec<CppExprRef>,
}

pub struct TypeExpression {
    pub the_type: TRef<dyn Type>,
}

//// C++ emission

fn write_statements(
    statements: &Vec<TRef<dyn Statement>>,
    spacing: u32,
    stream: &mut dyn CppWriter,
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

fn write_expr_as_stmt(expr: &dyn Expression, stream: &mut dyn CppWriter) -> io::Result<()> {
    stream.begin_line()?;
    stream.write_expr(expr)?;
    stream.write(b";")?;
    stream.end_line()?;
    Ok(())
}

impl Statement for StatementGroup {
    fn emit_cpp_stmt(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        write_statements(&self.statements, self.spacing, stream)
    }
}

pub struct BasicCppWriter<'a> {
    writer: &'a mut dyn io::Write,
    current_indent: i32,
}
impl<'a> BasicCppWriter<'a> {
    pub fn new(writer: &'a mut dyn io::Write) -> Self {
        Self {
            writer: writer,
            current_indent: 0,
        }
    }
}
pub trait CppWriter {
    fn write(&mut self, buf: &[u8]) -> io::Result<()>;
    fn write_expr(&mut self, expr: &dyn Expression) -> io::Result<()>;
    fn write_stmt(&mut self, expr: &dyn Statement) -> io::Result<()>;
    fn delta_indent(&mut self, delta: i32);
    // Emit a newline and indent to the beginning of the next based on the current indent
    fn begin_line(&mut self) -> io::Result<()>;
    fn end_line(&mut self) -> io::Result<()>;
}
impl<'a> CppWriter for BasicCppWriter<'a> {
    fn write(&mut self, buf: &[u8]) -> io::Result<()> {
        self.writer.write(buf)?;
        Ok(())
    }
    fn write_expr(&mut self, expr: &dyn Expression) -> io::Result<()> {
        expr.emit_cpp_expr(self)
    }
    fn write_stmt(&mut self, stmt: &dyn Statement) -> io::Result<()> {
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

fn format_float32(v: f32) -> String {
    format!("{:.?}f", v)
}

fn format_float64(v: f64) -> String {
    format!("{:.?}", v)
}

impl Expression for Float32Literal {
    fn emit_cpp_expr(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        stream.write(format_float32(self.literal_value).as_bytes())
    }
}

impl Expression for IntLiteral {
    fn emit_cpp_expr(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        stream.write(format!("{}", self.literal_value).as_bytes())
    }
}

impl Statement for IncludeStatement {
    fn emit_cpp_stmt(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        stream.begin_line()?;
        stream.write(b"#include ")?;
        match self.style {
            IncludeStyle::ANGLED => {
                stream.write(b"<")?;
                stream.write(self.path.as_bytes())?;
                stream.write(b">")?;
            }
            IncludeStyle::QUOTED => {
                stream.write(b"\"")?;
                stream.write(self.path.as_bytes())?;
                stream.write(b"\"")?;
            }
        }
        stream.end_line()?;
        Ok(())
    }
}

impl Expression for VariableDeclaration {
    fn emit_cpp_expr(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        self.variable_type.emit_cpp_expr(stream)?;
        stream.write(b" ")?;
        stream.write(self.variable_name.as_bytes())?;
        Ok(())
    }
}
impl Statement for VariableDeclaration {
    fn emit_cpp_stmt(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        write_expr_as_stmt(self, stream)
    }
}
impl Expression for VariableDeclarationWithSet {
    fn emit_cpp_expr(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        self.variable_type.emit_cpp_expr(stream)?;
        stream.write(b" ")?;
        stream.write(self.variable_name.as_bytes())?;
        stream.write(b" = ")?;
        self.value_expression.emit_cpp_expr(stream)?;
        Ok(())
    }
}
impl Statement for VariableDeclarationWithSet {
    fn emit_cpp_stmt(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        write_expr_as_stmt(self, stream)
    }
}

fn emit_function_params(
    params: &Vec<VariableDeclaration>,
    stream: &mut dyn CppWriter,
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
    statements: &Vec<TRef<dyn Statement>>,
    stream: &mut dyn CppWriter,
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

impl Statement for FunctionDefinition {
    fn emit_cpp_stmt(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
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

impl Statement for ConstructorDefinition {
    fn emit_cpp_stmt(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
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

impl Statement for ClassDefinition {
    fn emit_cpp_stmt(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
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

impl Statement for EnumDefinition {
    fn emit_cpp_stmt(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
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

impl Statement for VariableSet {
    fn emit_cpp_stmt(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        stream.begin_line()?;
        stream.write(self.variable_name.as_bytes())?;
        stream.write(b" = ")?;
        self.value_expression.emit_cpp_expr(stream)?;
        stream.write(b";")?;
        stream.end_line()?;
        Ok(())
    }
}

impl Expression for VariableGet {
    fn emit_cpp_expr(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        stream.write(self.variable_name.as_bytes())
    }
}

impl Statement for ForLoop {
    fn emit_cpp_stmt(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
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
impl Expression for NamedType {
    fn emit_cpp_expr(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        stream.write(self.type_name.as_bytes())
    }
}
impl Type for PointerType {}
impl Expression for PointerType {
    fn emit_cpp_expr(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        self.target_type.emit_cpp_expr(stream)?;
        stream.write(b" *")
    }
}
impl Type for ReferenceType {}
impl Expression for ReferenceType {
    fn emit_cpp_expr(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        self.target_type.emit_cpp_expr(stream)?;
        stream.write(b" &")
    }
}
impl Type for ConstType {}
impl Expression for ConstType {
    fn emit_cpp_expr(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        self.target_type.emit_cpp_expr(stream)?;
        stream.write(b" const")
    }
}

impl Type for TemplatedType {}
impl Expression for TemplatedType {
    fn emit_cpp_expr(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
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

impl Expression for TypeExpression {
    fn emit_cpp_expr(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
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

impl Expression for StructInitializer {
    fn emit_cpp_expr(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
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

impl Expression for SourceExpr {
    fn emit_cpp_expr(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        stream.write(self.source_text.as_bytes())?;
        Ok(())
    }
}
impl Statement for SourceExpr {
    fn emit_cpp_stmt(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        stream.begin_line()?;
        stream.write(self.source_text.as_bytes())?;
        stream.end_line()?;
        Ok(())
    }
}

fn write_template_arguments(args: &Vec<CppExprRef>, stream: &mut dyn CppWriter) -> io::Result<()> {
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
fn write_function_arguments(args: &Vec<CppExprRef>, stream: &mut dyn CppWriter) -> io::Result<()> {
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

impl Expression for FunctionCall {
    fn emit_cpp_expr(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        stream.write_expr(&(*self.function_expression))?;
        write_template_arguments(&self.template_argument_expressions, stream)?;
        write_function_arguments(&self.argument_expressions, stream)?;
        Ok(())
    }
}
impl Statement for FunctionCall {
    fn emit_cpp_stmt(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        write_expr_as_stmt(self, stream)
    }
}

impl Expression for SubscriptExpression {
    fn emit_cpp_expr(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        stream.write_expr(&(*self.object_expression))?;
        stream.write(b"[")?;
        stream.write_expr(&(*self.key_expression))?;
        stream.write(b"]")?;
        Ok(())
    }
}

impl Expression for MethodCall {
    fn emit_cpp_expr(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        stream.write_expr(&*self.object_expression)?;
        stream.write(b".")?;
        stream.write(self.method_name.as_bytes())?;
        write_template_arguments(&self.template_argument_expressions, stream)?;
        write_function_arguments(&self.argument_expressions, stream)?;
        Ok(())
    }
}
impl Statement for MethodCall {
    // TODO: Can we have this be the default implementation of Statement for
    // any given  expression?

    fn emit_cpp_stmt(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        write_expr_as_stmt(self, stream)
    }
}

impl InfixExpression {
    fn emit_cpp_expr2(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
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
impl Expression for InfixExpression {
    fn emit_cpp_expr(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        stream.write(b"(")?;
        self.emit_cpp_expr2(stream)?;
        stream.write(b")")?;
        Ok(())
    }
}
impl Statement for InfixExpression {
    fn emit_cpp_stmt(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
        stream.begin_line()?;
        self.emit_cpp_expr2(stream)?;
        stream.write(b";")?;
        stream.end_line()?;
        Ok(())
    }
}

impl Expression for IfElseExpression {
    fn emit_cpp_expr(&self, stream: &mut dyn CppWriter) -> io::Result<()> {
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

pub fn literal_float32(value: f32) -> CppExprRef {
    TRef::new(Float32Literal {
        literal_value: value,
    })
}
pub fn literal_int(value: i64) -> CppExprRef {
    TRef::new(IntLiteral {
        literal_value: value,
    })
}
pub fn expression(source_text: &str) -> CppExprRef {
    TRef::new(SourceExpr {
        source_text: source_text.to_string(),
    })
}
pub fn statement(source_text: &str) -> TRef<dyn Statement> {
    TRef::new(SourceExpr {
        source_text: source_text.to_string(),
    })
}
pub fn line_comment(text: &str) -> TRef<dyn Statement> {
    TRef::new(SourceExpr {
        source_text: format!("// {}", text),
    })
}
pub fn angled_include(path: &str) -> TRef<dyn Statement> {
    TRef::new(IncludeStatement {
        style: IncludeStyle::ANGLED,
        path: path.to_string(),
    })
}
pub fn quoted_include(path: &str) -> TRef<dyn Statement> {
    TRef::new(IncludeStatement {
        style: IncludeStyle::QUOTED,
        path: path.to_string(),
    })
}
pub fn identifier(identifier: &str) -> CppExprRef {
    // Same as expression for now...
    TRef::new(SourceExpr {
        source_text: identifier.to_string(),
    })
}
pub fn infix(a: CppExprRef, sym: &str, b: CppExprRef) -> CppExprRef {
    TRef::new(InfixExpression {
        symbol: sym.to_string(),
        argument_expressions: vec![a, b],
    })
}
pub fn subscript(obj: CppExprRef, key: CppExprRef) -> CppExprRef {
    TRef::new(SubscriptExpression {
        object_expression: obj,
        key_expression: key,
    })
}
pub fn template_funcall(
    funcname: &str,
    template_args: Vec<CppExprRef>,
    args: Vec<CppExprRef>,
) -> CppExprRef {
    TRef::new(FunctionCall {
        function_expression: identifier(funcname),
        template_argument_expressions: template_args,
        argument_expressions: args,
    })
}
pub fn funcall(funcname: &str, args: Vec<CppExprRef>) -> CppExprRef {
    TRef::new(FunctionCall {
        function_expression: identifier(funcname),
        template_argument_expressions: vec![],
        argument_expressions: args,
    })
}
pub fn funcall_stmt(funcname: &str, args: Vec<CppExprRef>) -> TRef<dyn Statement> {
    TRef::new(FunctionCall {
        function_expression: identifier(funcname),
        template_argument_expressions: vec![],
        argument_expressions: args,
    })
}
pub fn methcall(object: CppExprRef, methname: &str, args: Vec<CppExprRef>) -> CppExprRef {
    TRef::new(MethodCall {
        object_expression: object,
        method_name: methname.to_string(),
        template_argument_expressions: vec![],
        argument_expressions: args,
    })
}
pub fn methcall_stmt(
    object: CppExprRef,
    methname: &str,
    args: Vec<CppExprRef>,
) -> TRef<dyn Statement> {
    TRef::new(MethodCall {
        object_expression: object,
        method_name: methname.to_string(),
        template_argument_expressions: vec![],
        argument_expressions: args,
    })
}
pub fn literal_string(value: &str) -> CppExprRef {
    let mut src: String = "".to_string();
    src.push('"');
    src.push_str(value); // TODO ESCAPING!
    src.push('"');
    expression(src.as_str())
}

pub fn ref_type(target: TRef<dyn Type>) -> TRef<dyn Type> {
    TRef::new(ReferenceType {
        target_type: target,
    })
}
pub fn ptr_type(target: TRef<dyn Type>) -> TRef<dyn Type> {
    TRef::new(PointerType {
        target_type: target,
    })
}
pub fn const_type(target: TRef<dyn Type>) -> TRef<dyn Type> {
    TRef::new(ConstType {
        target_type: target,
    })
}
pub fn named_type(name: &str) -> TRef<dyn Type> {
    TRef::new(NamedType {
        type_name: name.to_string(),
    })
}
pub fn templated_type(target: TRef<dyn Type>, targs: Vec<CppExprRef>) -> TRef<dyn Type> {
    TRef::new(TemplatedType {
        target_type: target,
        template_argument_expressions: targs,
    })
}
pub fn type_expression(target: TRef<dyn Type>) -> CppExprRef {
    TRef::new(TypeExpression { the_type: target })
}
pub fn stmt_group(statements: Vec<TRef<dyn Statement>>, spacing: u32) -> TRef<dyn Statement> {
    TRef::new(StatementGroup {
        statements: statements,
        spacing: spacing,
    })
}

//// Expression compilation

pub struct TogvmCppExpressionContext<'a> {
    pub variables: &'a HashMap<String, CppExprRef>,
    pub functions: &'a HashMap<String, Box<TogvmCppableFunction>>,
    pub component_value_cppifier: ComponentValueCppifierPtr<'a>,
}

pub type ComponentValueCppifierPtr<'a> =
    &'a dyn Fn(&TogvmCppExpressionContext, &TvmExpression) -> io::Result<CppExprRef>;
pub type TogvmCppableFunction =
    dyn Fn(&TogvmCppExpressionContext, &Vec<TRef<TvmExpression>>) -> io::Result<CppExprRef>;

impl TogvmCppExpressionContext<'_> {
    fn togvm_funcall_to_cpp(
        &self,
        function_name: &str,
        argument_expressions: &Vec<TRef<TvmExpression>>,
    ) -> io::Result<CppExprRef> {
        match self.functions.get(function_name) {
            Some(cppable_function) => cppable_function(self, argument_expressions),
            None => compile_error2("togvm_funcall_to_cpp: Undefined function", function_name),
        }
    }

    pub fn togvm_expression_to_cpp(&self, expr: &TvmExpression) -> io::Result<CppExprRef> {
        match expr {
            // Hmm, LiteralFloat is supposed to be more generic; should work on f32s and f64s.
            // Everything as f32 for now for sake of the VCV code generator.
            TvmExpression::LiteralFloat { literal_value } => {
                Ok(literal_float32(*literal_value as f32))
            }
            TvmExpression::Variable { variable_name } => match self.variables.get(&**variable_name)
            {
                Some(var_value_expr) => Ok(var_value_expr.clone()),
                None => {
                    compile_error2("togvm_expression_to_cpp: Undefined variable", variable_name)
                }
            },
            TvmExpression::FunctionApplication {
                function_expression,
                argument_expressions,
            } => match &**function_expression {
                TvmExpression::Variable { variable_name } => {
                    self.togvm_funcall_to_cpp(&*variable_name, argument_expressions)
                }
                _ => compile_error2(
                    "togvm_expression_to_cpp: Unhandled function expression type (non-Variable)",
                    function_expression.type_name(),
                ),
            },
            TvmExpression::ComponentValue { .. } => (self.component_value_cppifier)(self, expr),
            TvmExpression::IfElseChain {
                conditionals,
                default_value_expression,
            } => {
                let mut cpp_expr = self.togvm_expression_to_cpp(default_value_expression)?;
                let mut i = conditionals.len();
                while i > 0 {
                    i = i - 1;
                    let cond = conditionals.get(i).unwrap();
                    cpp_expr = TRef::new(IfElseExpression {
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

#[cfg(test)]
mod expression_to_string_tests {
    use super::*;

    #[test]
    fn test_literal_float() {
        assert_eq!(
            "42.0f",
            Float32Literal {
                literal_value: 42.0
            }
            .to_string()
        );
    }
}
